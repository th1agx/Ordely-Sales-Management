import { createHash } from 'node:crypto';
import { HttpException, HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CancelOrderInput,
  ReturnOrderInput,
  ExternalInfoDto,
  OrderData,
  OrderDto,
  OrderEventDto,
  OrderFilter,
  OrderItemInput,
  OrderNoteInput,
  OrderOverviewDto,
  OrderQuery,
  OrderSummaryDto,
  OrderTotalsQuery,
  OrderUpdate,
} from '@ordely/contracts';
import { type Discount, itemFees, orderTotals, searchKey } from '@ordely/domain';
import { TenantContext } from '../../infrastructure/tenant-context.js';
import { TENANT_PRISMA, type TenantPrisma } from '../../infrastructure/tenant-prisma.js';
import { ValidationFailed } from '../../infrastructure/zod.pipe.js';
import { AllocationLedger } from '../fulfillment/ledger.js';
import { PlansService } from '../plans/plans.service.js';
import { AuditLog } from '../platform/audit-log.service.js';
import { conflict } from './errors.js';
import { customerSelect, providerOf, refundableOf, summaryItems, toSummary } from './mappers.js';
import { insertPayment } from './payments.service.js';
import { ProviderRefunds } from './provider-refunds.js';
import { OrdersReader } from './reader.js';
import { type LockedOrder, type Transaction, lockOrder, recalculateOrder } from './transaction.js';

const FILTERS = {
  all: {},
  draft: { lifecycle: 'draft' },
  awaiting: { fulfillmentStatus: { in: ['awaiting_purchase', 'partially_fulfilled'] } },
  ready: { fulfillmentStatus: 'ready_for_delivery' },
  with_balance: {
    lifecycle: 'confirmed',
    financialStatus: { in: ['pending', 'partially_paid'] },
  },
  to_receive: {
    lifecycle: 'confirmed',
    fulfillmentStatus: 'delivered',
    financialStatus: { in: ['pending', 'partially_paid'] },
  },
  done: { lifecycle: 'confirmed', fulfillmentStatus: 'delivered', financialStatus: 'paid' },
  cancelled: { lifecycle: 'cancelled' },
} satisfies Record<OrderFilter, object>;

const invalid = (path: string, message: string) => new ValidationFailed([{ path, message }]);

const toDiscount = (input: OrderData['discount']): Discount | null =>
  !input
    ? null
    : input.type === 'amount'
      ? { type: 'amount', amountMinor: BigInt(input.amountMinor) }
      : input;

const priced = (item: OrderItemInput) => ({
  quantity: item.quantity,
  unitPriceMinor: BigInt(item.unitPriceMinor),
  unitFeeMinor: BigInt(item.unitFeeMinor ?? 0),
});

const asDate = (value: string | null) => (value ? new Date(`${value}T00:00:00Z`) : null);

@Injectable()
export class OrdersService {
  constructor(
    @Inject(TENANT_PRISMA) private readonly prisma: TenantPrisma,
    private readonly tenant: TenantContext,
    private readonly audit: AuditLog,
    private readonly reader: OrdersReader,
    private readonly ledger: AllocationLedger,
    private readonly plans: PlansService,
    private readonly providerRefunds: ProviderRefunds,
  ) {}

  async list(query: OrderQuery): Promise<{ items: OrderSummaryDto[]; nextCursor: number | null }> {
    const { filter, search, customerId, cursor, limit } = query;
    const rows = await this.prisma.order.findMany({
      where: {
        AND: [
          FILTERS[filter],
          customerId ? { customerId } : {},
          search ? this.matching(search) : {},
          cursor ? { number: { lt: cursor } } : {},
        ],
      },
      include: { customer: { select: customerSelect }, items: summaryItems },
      orderBy: { number: 'desc' },
      take: limit + 1,
    });
    const page = rows.slice(0, limit);
    return {
      items: page.map(toSummary),
      nextCursor: rows.length > limit ? page.at(-1)!.number : null,
    };
  }

  /** `#12` ou `12` procura o número; texto procura o nome do cliente. */
  private matching(search: string) {
    const number = /^#?(\d{1,9})$/.exec(search)?.[1];
    if (number) return { number: Number(number) };
    const key = searchKey(search);
    // Um termo sem letras nem números não encontra nada.
    return key ? { customer: { searchName: { contains: key } } } : { number: -1 };
  }

  async overview({ customerId }: OrderTotalsQuery): Promise<OrderOverviewDto> {
    const base = customerId ? { customerId } : {};
    const names = Object.keys(FILTERS) as OrderFilter[];
    const counts: [OrderFilter, number][] = [];
    const amounts: [OrderFilter, { totalMinor: string; balanceMinor: string }][] = [];
    for (const name of names) {
      const { _count, _sum } = await this.prisma.order.aggregate({
        where: { AND: [base, FILTERS[name]] },
        _count: { _all: true },
        _sum: { totalMinor: true, paidMinor: true },
      });
      counts.push([name, _count._all]);
      const total = _sum.totalMinor ?? 0n;
      amounts.push([
        name,
        { totalMinor: String(total), balanceMinor: String(total - (_sum.paidMinor ?? 0n)) },
      ]);
    }
    const { _sum } = await this.prisma.order.aggregate({
      where: { ...base, lifecycle: 'confirmed' },
      _sum: { totalMinor: true, paidMinor: true },
    });
    const purchased = _sum.totalMinor ?? 0n;
    // O saldo de um cliente faz parte do atendimento; o total do negócio é do financeiro.
    const shown = Boolean(customerId) || this.tenant.can('finance.read');
    return {
      counts: Object.fromEntries(counts) as OrderOverviewDto['counts'],
      amounts: shown
        ? (Object.fromEntries(amounts) as NonNullable<OrderOverviewDto['amounts']>)
        : null,
      purchasedMinor: shown ? String(purchased) : null,
      receivableMinor: shown ? String(purchased - (_sum.paidMinor ?? 0n)) : null,
    };
  }

  get(id: string): Promise<OrderDto> {
    return this.reader.get(id);
  }

  async history(id: string): Promise<OrderEventDto[]> {
    await this.get(id);
    const events = await this.prisma.auditEvent.findMany({
      where: { orderId: id },
      orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
    });
    const actors = await this.prisma.user.findMany({
      where: { id: { in: events.flatMap((event) => event.actorUserId ?? []) } },
      select: { id: true, name: true },
    });
    const names = new Map(actors.map((actor) => [actor.id, actor.name]));
    return events.map((event) => ({
      id: event.id,
      action: event.action,
      actorName: (event.actorUserId && names.get(event.actorUserId)) || null,
      occurredAt: event.occurredAt.toISOString(),
      data: event.data as Record<string, unknown> | null,
    }));
  }

  /** Uma anotação entra no histórico e não muda o pedido. */
  async addNote(id: string, { text }: OrderNoteInput): Promise<OrderEventDto[]> {
    await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id }, select: { id: true } });
      if (!order) throw new NotFoundException();
      await this.record(tx, id, 'order.note_added', { text });
    });
    return this.history(id);
  }

  /**
   * Cria o pedido. `origin` vale para o que chega de fora (o site do vendedor): guarda o que ele
   * mandou, registra a origem no histórico e aceita um pedido sem itens, quando nenhum SKU foi
   * reconhecido, para o vendedor ainda saber que ele chegou.
   */
  async create(
    input: OrderData,
    idempotencyKey: string | undefined,
    origin?: { external: ExternalInfoDto; apiKeyId: string },
  ): Promise<OrderDto> {
    const { organizationId } = this.tenant.require();
    // O mesmo corpo com a mesma chave é repetição; outro corpo com a mesma chave é engano. O
    // pedido do site tem a chave da origem e vale como repetido mesmo com outro corpo.
    const fingerprint = origin
      ? null
      : createHash('sha256').update(JSON.stringify(input)).digest('base64url');
    const repeated = async () => {
      if (!idempotencyKey) return null;
      const found = await this.prisma.order.findFirst({
        where: { idempotencyKey },
        select: { id: true, idempotencyFingerprint: true },
      });
      // Pedidos de antes da impressão não têm com o que comparar: valem como repetição.
      if (
        fingerprint &&
        found?.idempotencyFingerprint &&
        found.idempotencyFingerprint !== fingerprint
      ) {
        throw conflict('IDEMPOTENCY_CONFLICT');
      }
      return found;
    };
    const existing = await repeated();
    if (existing) return this.get(existing.id);
    // Rascunho não conta no limite do plano: só o pedido confirmado.
    if (!input.draft) await this.plans.assertCanConfirmOrder();

    const totals = orderTotals(
      input.items.map(priced),
      toDiscount(input.discount),
      toDiscount(input.fee),
    );
    if (!totals) throw invalid('discount', 'O desconto é maior que o subtotal.');
    if (input.draft && input.advance) {
      throw invalid('advance', 'Um rascunho não recebe pagamento.');
    }

    let id: string;
    try {
      id = await this.prisma.$transaction(async (tx) => {
        await this.assertCustomer(tx, input.customerId);
        const products = await this.sellable(tx, input.items);
        const { nextOrderNumber, baseCurrency } = await tx.organization.update({
          where: { id: organizationId },
          data: { nextOrderNumber: { increment: 1 } },
          select: { nextOrderNumber: true, baseCurrency: true },
        });
        const lifecycle = input.draft ? 'draft' : 'confirmed';
        const order = await tx.order.create({
          data: {
            organizationId,
            number: nextOrderNumber - 1,
            customerId: input.customerId,
            lifecycle,
            fulfillmentStatus: input.draft ? 'draft' : 'awaiting_purchase',
            financialStatus: 'pending',
            currency: baseCurrency,
            ...totals,
            expectedFulfillmentDate: asDate(input.expectedDate ?? null),
            notes: input.notes ?? null,
            confirmedAt: input.draft ? null : new Date(),
            idempotencyKey: idempotencyKey ?? null,
            idempotencyFingerprint: idempotencyKey ? fingerprint : null,
            ...(origin ? { external: origin.external } : {}),
          },
        });
        await tx.orderItem.createMany({
          data: input.items.map((item, position) => ({
            organizationId,
            orderId: order.id,
            productId: item.productId,
            productName: products.get(item.productId)!,
            position,
            ...priced(item),
          })),
        });
        await this.record(tx, order.id, 'order.created', {
          draft: input.draft,
          totalMinor: String(totals.totalMinor),
          ...(origin
            ? {
                source: origin.external.source,
                reference: origin.external.reference,
                apiKeyId: origin.apiKeyId,
              }
            : {}),
        });
        if (input.advance) {
          await insertPayment(tx, this.audit, this.tenant.require(), {
            order: { id: order.id, currency: baseCurrency },
            input: input.advance,
            balanceMinor: totals.totalMinor,
            idempotencyKey: `order:${order.id}:advance`,
          });
        }
        await recalculateOrder(tx, order.id);
        return order.id;
      });
    } catch (error) {
      // Duas requisições com a mesma chave ao mesmo tempo: vale a que chegou primeiro.
      const first = await repeated();
      if (!first) throw error;
      id = first.id;
    }
    return this.get(id);
  }

  async update(id: string, input: OrderUpdate, version: string | undefined): Promise<OrderDto> {
    if (!version) {
      throw new HttpException(
        { code: 'VERSION_REQUIRED', message: 'Informe a versão do pedido em If-Match.' },
        HttpStatus.PRECONDITION_REQUIRED,
      );
    }
    const { organizationId } = this.tenant.require();
    await this.prisma.$transaction(async (tx) => {
      await this.ledger.lock(tx);
      const order = await lockOrder(tx, organizationId, id);
      if (version.replaceAll('"', '') !== order.updatedAt.toISOString()) {
        throw new HttpException(
          {
            code: 'ORDER_CHANGED',
            message: 'O pedido mudou enquanto você editava. Confira e tente de novo.',
          },
          HttpStatus.PRECONDITION_FAILED,
        );
      }
      if (order.lifecycle === 'cancelled') throw conflict('ORDER_CANCELLED');
      if (input.customerId && input.customerId !== order.customerId) {
        await this.assertCustomer(tx, input.customerId);
      }

      const next = input.items;
      const discount =
        input.discount === undefined
          ? { type: 'amount' as const, amountMinor: order.discountMinor }
          : toDiscount(input.discount);
      const fee =
        input.fee === undefined
          ? // A soma das taxas dos itens não vira taxa do pedido quando elas saem.
            {
              type: 'amount' as const,
              amountMinor: itemFees(order.items) > 0n ? 0n : order.feeMinor,
            }
          : toDiscount(input.fee);
      const totals = orderTotals(next ? next.map(priced) : order.items, discount, fee);
      if (!totals) throw invalid('discount', 'O desconto é maior que o subtotal.');
      const paid = order.payments.reduce((sum, payment) => sum + payment.amountMinor, 0n);
      if (paid > totals.totalMinor) throw conflict('TOTAL_BELOW_PAID');

      const items = next ? await this.replaceItems(tx, order, next) : null;
      await tx.order.update({
        where: { id },
        data: {
          ...totals,
          ...(input.customerId ? { customerId: input.customerId } : {}),
          ...(input.expectedDate === undefined
            ? {}
            : { expectedFulfillmentDate: asDate(input.expectedDate) }),
          ...(input.notes === undefined ? {} : { notes: input.notes }),
        },
      });
      await recalculateOrder(tx, id);

      const currentDate = order.expectedFulfillmentDate?.toISOString().slice(0, 10) ?? null;
      const fields = [
        input.customerId && input.customerId !== order.customerId ? 'customer' : null,
        input.expectedDate !== undefined && input.expectedDate !== currentDate
          ? 'expectedDate'
          : null,
        input.notes !== undefined && input.notes !== order.notes ? 'notes' : null,
        totals.discountMinor !== order.discountMinor ? 'discount' : null,
        totals.feeMinor !== order.feeMinor ? 'fee' : null,
      ].filter((field) => field !== null);
      const changedItems = items && Object.values(items).some((list) => list.length > 0);
      if (fields.length > 0 || changedItems) {
        await this.record(tx, id, 'order.updated', {
          fields,
          ...(items ?? {}),
          totalMinor: { from: String(order.totalMinor), to: String(totals.totalMinor) },
        });
      }
    });
    return this.get(id);
  }

  async confirm(id: string): Promise<OrderDto> {
    const { organizationId } = this.tenant.require();
    await this.plans.assertCanConfirmOrder();
    await this.prisma.$transaction(async (tx) => {
      const order = await lockOrder(tx, organizationId, id);
      if (order.lifecycle !== 'draft') throw conflict('ORDER_NOT_DRAFT');
      await tx.order.update({
        where: { id },
        data: { lifecycle: 'confirmed', confirmedAt: new Date() },
      });
      await recalculateOrder(tx, id);
      await this.record(tx, id, 'order.confirmed', {});
    });
    return this.get(id);
  }

  async cancel(id: string, input: CancelOrderInput): Promise<OrderDto> {
    const { organizationId, userId } = this.tenant.require();
    await this.prisma.$transaction(
      async (tx) => {
        await this.ledger.lock(tx);
        const order = await lockOrder(tx, organizationId, id);
        if (order.lifecycle === 'cancelled') throw conflict('ORDER_CANCELLED');
        const delivered = order.items.reduce((sum, item) => sum + item.deliveredQuantity, 0);
        if (delivered > 0 && !input.returned) throw conflict('ORDER_HAS_DELIVERIES');
        // O cliente devolveu o que recebeu: as unidades voltam para a loja, ainda compradas para o
        // pedido, e seguem o destino escolhido abaixo (sobra ou baixa).
        if (delivered > 0) {
          const active = await tx.delivery.findMany({
            where: { orderId: id, revertedAt: null },
            include: { items: true },
          });
          for (const delivery of active) {
            for (const line of delivery.items) {
              await tx.orderItem.update({
                where: { id: line.orderItemId },
                data: { deliveredQuantity: { decrement: line.quantity } },
              });
            }
            await tx.delivery.update({
              where: { id: delivery.id },
              data: { revertedAt: new Date(), revertedById: userId },
            });
          }
        }
        if (order.paidMinor > 0n && !input.paid) throw conflict('CANCEL_NEEDS_DECISION');

        let refundedMinor = 0n;
        if (input.paid === 'refund') {
          for (const payment of order.payments) {
            const rest = refundableOf(payment, order.payments);
            if (rest <= 0n) continue;
            // O que entrou pelo link volta ao cliente no provedor, antes de entrar nas contas.
            if (input.viaProvider && providerOf(payment)) {
              await this.providerRefunds.refund(payment, rest, `cancel:${payment.id}`);
            }
            refundedMinor += rest;
            await tx.payment.create({
              data: {
                organizationId,
                orderId: id,
                amountMinor: -rest,
                currency: order.currency,
                method: payment.method,
                paidAt: new Date(),
                refundOfPaymentId: payment.id,
                idempotencyKey: `cancel:${payment.id}`,
                recordedById: userId,
                notes: 'Estorno do cancelamento',
              },
            });
          }
        }
        // As unidades compradas para o pedido viram sobra, com o custo de origem. Se não voltam ao
        // estoque (estragaram, o cliente ficou com elas), saem dele com uma baixa.
        let writtenOff = 0;
        for (const item of order.items) {
          if (item.allocatedQuantity === 0) continue;
          const released = await this.ledger.releaseFromItem(tx, item.id, item.allocatedQuantity);
          if (input.stock !== 'writeoff') continue;
          for (const { lineId, quantity } of released) {
            await tx.writeOff.create({
              data: {
                organizationId,
                purchaseLineId: lineId,
                quantity,
                reason: `Pedido #${order.number} cancelado: ${input.reason}`,
                recordedById: userId,
              },
            });
            await tx.purchaseLine.update({
              where: { id: lineId },
              data: { writtenOffQuantity: { increment: quantity } },
            });
            writtenOff += quantity;
          }
        }
        await tx.orderItem.updateMany({ where: { orderId: id }, data: { purchaseCycleId: null } });
        await tx.order.update({
          where: { id },
          data: {
            lifecycle: 'cancelled',
            cancelledAt: new Date(),
            cancellationReason: input.reason ?? null,
          },
        });
        await recalculateOrder(tx, id);
        await this.record(tx, id, 'order.cancelled', {
          paid: order.paidMinor > 0n ? input.paid! : null,
          refundedMinor: String(refundedMinor),
          viaProvider: input.viaProvider === true,
          stock: writtenOff > 0 ? 'writeoff' : 'return',
          writtenOff,
          returnedUnits: delivered,
          reason: input.reason ?? null,
        });
      },
      { timeout: 20_000 },
    );
    return this.get(id);
  }

  /**
   * O cliente devolve parte do que recebeu: as unidades saem do pedido (que fica menor), o valor
   * pode voltar e as unidades seguem para a sobra ou saem do estoque com uma baixa.
   */
  async giveBack(id: string, input: ReturnOrderInput): Promise<OrderDto> {
    const { organizationId, userId } = this.tenant.require();
    await this.prisma.$transaction(
      async (tx) => {
        await this.ledger.lock(tx);
        const order = await lockOrder(tx, organizationId, id);
        if (order.lifecycle !== 'confirmed') throw conflict('ORDER_NOT_CONFIRMED');
        const wanted = new Map<string, number>();
        for (const { itemId, quantity } of input.items) {
          wanted.set(itemId, (wanted.get(itemId) ?? 0) + quantity);
        }
        for (const [itemId, quantity] of wanted) {
          const item = order.items.find((line) => line.id === itemId);
          if (!item) throw new NotFoundException();
          if (quantity > item.deliveredQuantity) throw conflict('RETURN_TOO_MANY');
        }
        if (order.items.every((item) => (wanted.get(item.id) ?? 0) >= item.quantity)) {
          throw conflict('RETURN_ALL_USE_CANCEL');
        }

        // Devolve o dinheiro, do pagamento mais recente ao mais antigo.
        let toRefund = BigInt(input.refundMinor);
        let refundedMinor = 0n;
        const payments = [...order.payments]
          .filter((payment) => payment.refundOfPaymentId === null)
          .sort((a, b) => b.paidAt.getTime() - a.paidAt.getTime());
        for (const payment of payments) {
          if (toRefund <= 0n) break;
          const rest = refundableOf(payment, order.payments);
          const amount = rest < toRefund ? rest : toRefund;
          if (amount <= 0n) continue;
          const key = `return:${payment.id}:${rest}`;
          if (input.viaProvider && providerOf(payment)) {
            await this.providerRefunds.refund(payment, amount, key);
          }
          await tx.payment.create({
            data: {
              organizationId,
              orderId: id,
              amountMinor: -amount,
              currency: order.currency,
              method: payment.method,
              paidAt: new Date(),
              refundOfPaymentId: payment.id,
              idempotencyKey: key,
              recordedById: userId,
              notes: 'Estorno de devolução',
            },
          });
          toRefund -= amount;
          refundedMinor += amount;
        }
        if (toRefund > 0n) throw conflict('RETURN_REFUND_TOO_MUCH');

        // As entregas perdem as unidades devolvidas, da mais nova para a mais antiga.
        const deliveries = await tx.delivery.findMany({
          where: { orderId: id, revertedAt: null },
          include: { items: true },
          orderBy: { deliveredAt: 'desc' },
        });
        const summary: { itemId: string; quantity: number; name: string }[] = [];
        let writtenOff = 0;
        for (const [itemId, quantity] of wanted) {
          const item = order.items.find((line) => line.id === itemId)!;
          let left = quantity;
          for (const delivery of deliveries) {
            for (const line of delivery.items.filter((row) => row.orderItemId === itemId)) {
              if (left === 0) break;
              const take = Math.min(left, line.quantity);
              left -= take;
              if (take === line.quantity) {
                await tx.deliveryItem.delete({ where: { id: line.id } });
              } else {
                await tx.deliveryItem.update({
                  where: { id: line.id },
                  data: { quantity: { decrement: take } },
                });
              }
              line.quantity -= take;
            }
          }
          await tx.orderItem.update({
            where: { id: itemId },
            data: { deliveredQuantity: { decrement: quantity } },
          });
          const released = await this.ledger.releaseFromItem(tx, itemId, quantity);
          if (input.stock === 'writeoff') {
            for (const { lineId, quantity: units } of released) {
              await tx.writeOff.create({
                data: {
                  organizationId,
                  purchaseLineId: lineId,
                  quantity: units,
                  reason: `Pedido #${order.number} devolvido: ${input.reason}`,
                  recordedById: userId,
                },
              });
              await tx.purchaseLine.update({
                where: { id: lineId },
                data: { writtenOffQuantity: { increment: units } },
              });
              writtenOff += units;
            }
          }
          if (quantity === item.quantity) {
            await tx.orderItem.delete({ where: { id: itemId } });
          } else {
            await tx.orderItem.update({
              where: { id: itemId },
              data: { quantity: { decrement: quantity } },
            });
          }
          summary.push({ itemId, quantity, name: item.productName });
        }
        // A taxa por produto volta junto com as unidades: sem item com taxa, não sobra taxa.
        if (itemFees(order.items) > 0n) {
          await tx.order.update({ where: { id }, data: { feeMinor: 0n } });
        }
        // Entrega que ficou sem unidades vira registro de entrega desfeita.
        for (const delivery of deliveries) {
          if (delivery.items.some((row) => row.quantity > 0)) continue;
          await tx.delivery.update({
            where: { id: delivery.id },
            data: { revertedAt: new Date(), revertedById: userId },
          });
        }
        await recalculateOrder(tx, id);
        await this.record(tx, id, 'order.returned', {
          items: summary.map(({ quantity, name }) => ({ quantity, name })),
          refundedMinor: String(refundedMinor),
          viaProvider: input.viaProvider === true,
          stock: writtenOff > 0 ? 'writeoff' : 'return',
          writtenOff,
          reason: input.reason ?? null,
        });
      },
      { timeout: 20_000 },
    );
    return this.get(id);
  }

  /** Aplica a nova lista de itens respeitando o que já foi alocado e entregue (PRODUCT §6.4). */
  private async replaceItems(tx: Transaction, order: LockedOrder, next: OrderItemInput[]) {
    const { organizationId } = this.tenant.require();
    const current = new Map(order.items.map((item) => [item.id, item]));
    const kept = new Set(next.flatMap((item) => item.id ?? []));
    if (kept.size !== next.filter((item) => item.id).length) {
      throw invalid('items', 'Um item aparece duas vezes.');
    }
    const removed = order.items.filter((item) => !kept.has(item.id));
    if (removed.some((item) => item.allocatedQuantity > 0 || item.deliveredQuantity > 0)) {
      throw conflict('ORDER_ITEM_IN_USE');
    }
    const added = next.filter((item) => !item.id);
    const products = await this.sellable(tx, added);

    const changed = [];
    for (const [position, item] of next.entries()) {
      if (!item.id) continue;
      const before = current.get(item.id);
      if (!before || before.productId !== item.productId) {
        throw invalid(`items.${position}`, 'Este item não é do pedido.');
      }
      if (item.quantity < before.deliveredQuantity) throw conflict('ORDER_ITEM_BELOW_DELIVERED');
      if (item.quantity < before.allocatedQuantity) throw conflict('ORDER_ITEM_BELOW_ALLOCATED');
      const { quantity, unitPriceMinor, unitFeeMinor } = priced(item);
      const repriced =
        unitPriceMinor !== before.unitPriceMinor || unitFeeMinor !== before.unitFeeMinor;
      if (repriced && before.deliveredQuantity > 0) throw conflict('ORDER_ITEM_DELIVERED');
      await tx.orderItem.update({
        where: { id: item.id },
        data: { quantity, unitPriceMinor, unitFeeMinor, position },
      });
      if (repriced || quantity !== before.quantity) {
        changed.push({
          name: before.productName,
          quantity: { from: before.quantity, to: quantity },
          unitPriceMinor: { from: String(before.unitPriceMinor), to: String(unitPriceMinor) },
        });
      }
    }
    if (removed.length > 0) {
      const ids = removed.map((item) => item.id);
      // Restam só linhas de entregas desfeitas, que o histórico já registrou.
      await tx.deliveryItem.deleteMany({ where: { orderItemId: { in: ids } } });
      await tx.orderItem.deleteMany({ where: { id: { in: ids } } });
    }
    if (added.length > 0) {
      await tx.orderItem.createMany({
        data: next.flatMap((item, position) =>
          item.id
            ? []
            : [
                {
                  organizationId,
                  orderId: order.id,
                  productId: item.productId,
                  productName: products.get(item.productId)!,
                  position,
                  ...priced(item),
                },
              ],
        ),
      });
    }
    return {
      added: added.map((item) => ({
        name: products.get(item.productId)!,
        quantity: item.quantity,
      })),
      removed: removed.map((item) => ({ name: item.productName, quantity: item.quantity })),
      changed,
    };
  }

  private async assertCustomer(tx: Transaction, id: string): Promise<void> {
    const customer = await tx.customer.findUnique({ where: { id }, select: { archivedAt: true } });
    if (!customer) throw invalid('customerId', 'Cliente não encontrado.');
    if (customer.archivedAt) {
      throw invalid('customerId', 'Este cliente está arquivado. Restaure para vender a ele.');
    }
  }

  /** Nomes dos produtos que podem entrar num pedido novo: existentes e ativos. */
  private async sellable(tx: Transaction, items: readonly OrderItemInput[]) {
    const ids = [...new Set(items.map((item) => item.productId))];
    const products = ids.length
      ? await tx.product.findMany({
          where: { id: { in: ids }, active: true },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(products.map((product) => [product.id, product.name]));
    if (ids.some((id) => !names.has(id))) {
      throw invalid('items', 'Um dos produtos não existe ou está inativo.');
    }
    return names;
  }

  private record(
    tx: Transaction,
    orderId: string,
    action: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    const { organizationId, userId } = this.tenant.require();
    return this.audit.record(tx, {
      organizationId,
      actorUserId: userId,
      action,
      entityType: 'order',
      entityId: orderId,
      orderId,
      data: data as Record<string, string>,
    });
  }
}
