import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  OrderDto,
  PaymentInput,
  ReceiptDto,
  ReceiptInput,
  RefundInput,
  ResolveUnappliedInput,
} from '@ordely/contracts';
import { canStillDeletePayment, distributeReceipt } from '@ordely/domain';
import { isUniqueViolation } from '../../infrastructure/database-errors.js';
import { type Tenant, TenantContext } from '../../infrastructure/tenant-context.js';
import { TENANT_PRISMA, type TenantPrisma } from '../../infrastructure/tenant-prisma.js';
import { ValidationFailed } from '../../infrastructure/zod.pipe.js';
import { AuditLog } from '../platform/audit-log.service.js';
import { conflict } from './errors.js';
import { refundableOf } from './mappers.js';
import { ProviderRefunds } from './provider-refunds.js';
import { OrdersReader } from './reader.js';
import { type LockedOrder, type Transaction, lockOrder, recalculateOrder } from './transaction.js';
import { UNAPPLIED_RESOLVED, unappliedPayments } from './unapplied.js';

/** Registra um pagamento já com o pedido travado (ou recém-criado) pela transação. */
export async function insertPayment(
  tx: Transaction,
  audit: AuditLog,
  { organizationId, userId }: Tenant,
  {
    order,
    input,
    balanceMinor,
    idempotencyKey,
  }: {
    order: { id: string; currency: string };
    input: Omit<PaymentInput, 'amountMinor'> & { amountMinor: string };
    balanceMinor: bigint;
    idempotencyKey: string;
  },
): Promise<void> {
  const amountMinor = BigInt(input.amountMinor);
  if (amountMinor > balanceMinor) throw conflict('PAYMENT_ABOVE_BALANCE');
  const { paymentMethods } = await tx.organization.findFirstOrThrow({
    select: { paymentMethods: true },
  });
  if (!paymentMethods.includes(input.method)) {
    throw new ValidationFailed([
      { path: 'method', message: 'A loja não aceita esta forma de pagamento.' },
    ]);
  }
  const payment = await tx.payment.create({
    data: {
      organizationId,
      orderId: order.id,
      amountMinor,
      currency: order.currency,
      method: input.method,
      paidAt: input.paidAt ? new Date(input.paidAt) : new Date(),
      notes: input.notes ?? null,
      transactionId: input.transactionId ?? null,
      idempotencyKey,
      recordedById: userId,
    },
  });
  await audit.record(tx, {
    organizationId,
    actorUserId: userId,
    action: 'payment.recorded',
    entityType: 'payment',
    entityId: payment.id,
    orderId: order.id,
    data: { amountMinor: String(amountMinor), method: input.method },
  });
}

@Injectable()
export class PaymentsService {
  constructor(
    @Inject(TENANT_PRISMA) private readonly prisma: TenantPrisma,
    private readonly tenant: TenantContext,
    private readonly audit: AuditLog,
    private readonly reader: OrdersReader,
    private readonly providerRefunds: ProviderRefunds,
  ) {}

  record(orderId: string, input: PaymentInput, idempotencyKey: string): Promise<OrderDto> {
    return this.onLockedOrder(orderId, async (tx, order) => {
      if (await this.isRepeated(tx, idempotencyKey, orderId, BigInt(input.amountMinor))) return;
      if (order.lifecycle !== 'confirmed') throw conflict('ORDER_NOT_PAYABLE');
      await insertPayment(tx, this.audit, this.tenant.require(), {
        order,
        input,
        balanceMinor: order.totalMinor - order.paidMinor,
        idempotencyKey,
      });
    });
  }

  /**
   * Um valor recebido de um cliente, repartido entre os pedidos dele com saldo: um pagamento por
   * pedido, todos ou nenhum. Repetir a mesma chave devolve o que já foi registrado.
   */
  async receive(
    customerId: string,
    input: ReceiptInput,
    idempotencyKey: string,
  ): Promise<ReceiptDto> {
    try {
      return await this.receiveOnce(customerId, input, idempotencyKey);
    } catch (error) {
      // Dois envios juntos com a mesma chave: o segundo esbarra na chave única e, de novo,
      // encontra o recebimento do primeiro.
      if (!isUniqueViolation(error)) throw error;
      return this.receiveOnce(customerId, input, idempotencyKey);
    }
  }

  private async receiveOnce(
    customerId: string,
    input: ReceiptInput,
    idempotencyKey: string,
  ): Promise<ReceiptDto> {
    const tenant = this.tenant.require();
    const amountMinor = BigInt(input.amountMinor);
    return this.prisma.$transaction(async (tx) => {
      // Cada pagamento leva a chave do recebimento mais o pedido; achar um é achar o recebimento.
      const replay = async (): Promise<ReceiptDto | null> => {
        const earlier = await tx.payment.findMany({
          where: { idempotencyKey: { startsWith: `${idempotencyKey}:` } },
          include: { order: { select: { number: true, customerId: true } } },
          orderBy: { order: { number: 'asc' } },
        });
        if (earlier.length === 0) return null;
        const total = earlier.reduce((sum, payment) => sum + payment.amountMinor, 0n);
        if (earlier[0]!.order.customerId !== customerId || total !== amountMinor) {
          throw conflict('IDEMPOTENCY_CONFLICT');
        }
        return this.receiptOf(
          earlier.map((payment) => ({
            orderId: payment.orderId,
            orderNumber: payment.order.number,
            amountMinor: payment.amountMinor,
          })),
        );
      };
      const before = await replay();
      if (before) return before;

      if (!(await tx.customer.findFirst({ where: { id: customerId }, select: { id: true } }))) {
        throw new NotFoundException();
      }
      // Sempre do mais antigo ao mais novo: dois recebimentos juntos travam na mesma ordem.
      const open = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM orders
        WHERE organization_id = ${tenant.organizationId}::uuid
          AND customer_id = ${customerId}::uuid
          AND lifecycle = 'confirmed'
          AND total_minor > paid_minor
        ORDER BY number
        FOR UPDATE`;
      // Outro envio com a mesma chave pode ter terminado enquanto esperávamos a trava.
      const during = await replay();
      if (during) return during;
      const orders = await tx.order.findMany({
        where: { id: { in: open.map((row) => row.id) } },
        orderBy: { number: 'asc' },
      });
      const balanceOf = (order: (typeof orders)[number]) => order.totalMinor - order.paidMinor;

      const shares = input.shares
        ? this.checkedShares(input.shares, amountMinor, orders, balanceOf)
        : this.automaticShares(amountMinor, orders, balanceOf);

      const applied: { orderId: string; orderNumber: number; amountMinor: bigint }[] = [];
      for (const order of orders) {
        const share = shares.get(order.id);
        if (share === undefined) continue;
        await insertPayment(tx, this.audit, tenant, {
          order,
          input: {
            amountMinor: String(share),
            method: input.method,
            ...(input.paidAt ? { paidAt: input.paidAt } : {}),
            ...(input.notes ? { notes: input.notes } : {}),
          },
          balanceMinor: balanceOf(order),
          idempotencyKey: `${idempotencyKey}:${order.id}`,
        });
        await recalculateOrder(tx, order.id);
        applied.push({ orderId: order.id, orderNumber: order.number, amountMinor: share });
      }
      return this.receiptOf(applied);
    });
  }

  private automaticShares<Order extends { id: string; number: number }>(
    amountMinor: bigint,
    orders: Order[],
    balanceOf: (order: Order) => bigint,
  ): Map<string, bigint> {
    const { shares, leftoverMinor } = distributeReceipt(
      amountMinor,
      orders.map((order) => ({
        orderId: order.id,
        orderNumber: order.number,
        balanceMinor: balanceOf(order),
      })),
    );
    if (leftoverMinor > 0n) throw conflict('RECEIPT_ABOVE_BALANCE');
    return new Map(shares.map((share) => [share.orderId, share.amountMinor]));
  }

  /** O ajuste de quem registra: só pedidos abertos deste cliente, sem repetir, somando o valor. */
  private checkedShares<Order extends { id: string }>(
    shares: NonNullable<ReceiptInput['shares']>,
    amountMinor: bigint,
    orders: Order[],
    balanceOf: (order: Order) => bigint,
  ): Map<string, bigint> {
    const byOrder = new Map<string, bigint>();
    for (const share of shares) {
      if (byOrder.has(share.orderId)) throw conflict('RECEIPT_ORDER_NOT_OPEN');
      byOrder.set(share.orderId, BigInt(share.amountMinor));
    }
    for (const orderId of byOrder.keys()) {
      if (!orders.some((order) => order.id === orderId)) throw conflict('RECEIPT_ORDER_NOT_OPEN');
    }
    const sum = [...byOrder.values()].reduce((total, value) => total + value, 0n);
    if (sum !== amountMinor) throw conflict('RECEIPT_SHARES_MISMATCH');
    for (const order of orders) {
      if ((byOrder.get(order.id) ?? 0n) > balanceOf(order)) throw conflict('PAYMENT_ABOVE_BALANCE');
    }
    return byOrder;
  }

  private receiptOf(
    payments: { orderId: string; orderNumber: number; amountMinor: bigint }[],
  ): ReceiptDto {
    return {
      amountMinor: String(payments.reduce((sum, payment) => sum + payment.amountMinor, 0n)),
      payments: payments.map((payment) => ({
        orderId: payment.orderId,
        orderNumber: payment.orderNumber,
        amountMinor: String(payment.amountMinor),
      })),
    };
  }

  refund(
    orderId: string,
    paymentId: string,
    input: RefundInput,
    idempotencyKey: string,
  ): Promise<OrderDto> {
    const { organizationId, userId } = this.tenant.require();
    const amountMinor = BigInt(input.amountMinor);
    return this.onLockedOrder(orderId, async (tx, order) => {
      const payment = this.find(order, paymentId);
      if (await this.isRepeated(tx, idempotencyKey, orderId, -amountMinor)) return;
      if (amountMinor > refundableOf(payment, order.payments)) {
        throw conflict('REFUND_ABOVE_PAYMENT');
      }
      // O dinheiro volta ao cliente primeiro; só então o estorno entra nas contas da loja.
      if (input.viaProvider) {
        await this.providerRefunds.refund(payment, amountMinor, `refund:${idempotencyKey}`);
      }
      const refund = await tx.payment.create({
        data: {
          organizationId,
          orderId,
          amountMinor: -amountMinor,
          currency: order.currency,
          method: payment.method,
          paidAt: new Date(),
          notes: input.notes ?? null,
          refundOfPaymentId: payment.id,
          idempotencyKey,
          recordedById: userId,
        },
      });
      await this.audit.record(tx, {
        organizationId,
        actorUserId: userId,
        action: 'payment.refunded',
        entityType: 'payment',
        entityId: refund.id,
        orderId,
        data: {
          amountMinor: String(amountMinor),
          refundOfPaymentId: payment.id,
          viaProvider: input.viaProvider === true,
        },
      });
    });
  }

  /** Só para erro de digitação, nos primeiros minutos; depois, a correção é um estorno. */
  remove(orderId: string, paymentId: string): Promise<OrderDto> {
    const { organizationId, userId } = this.tenant.require();
    return this.onLockedOrder(orderId, async (tx, order) => {
      const payment = this.find(order, paymentId);
      if (!canStillDeletePayment(payment.createdAt, new Date())) {
        throw conflict('PAYMENT_DELETE_EXPIRED');
      }
      if (order.payments.some((other) => other.refundOfPaymentId === paymentId)) {
        throw conflict('PAYMENT_HAS_REFUNDS');
      }
      await tx.payment.delete({ where: { id: paymentId } });
      await this.audit.record(tx, {
        organizationId,
        actorUserId: userId,
        action: 'payment.deleted',
        entityType: 'payment',
        entityId: paymentId,
        orderId,
        data: {
          amountMinor: String(payment.amountMinor),
          method: payment.method,
          paidAt: payment.paidAt.toISOString(),
        },
      });
    });
  }

  /**
   * Tira o aviso do pagamento pelo link que não coube no pedido: a loja devolveu ao cliente ou
   * acertou de outro jeito. O registro fica no histórico, com quem resolveu.
   */
  resolveUnapplied(orderId: string, input: ResolveUnappliedInput): Promise<OrderDto> {
    const { organizationId, userId } = this.tenant.require();
    return this.onLockedOrder(orderId, async (tx) => {
      const found = (await unappliedPayments(tx, orderId)).find(
        (payment) =>
          payment.provider === input.provider &&
          payment.providerPaymentId === input.providerPaymentId,
      );
      if (!found) throw new NotFoundException();
      await this.audit.record(tx, {
        organizationId,
        actorUserId: userId,
        action: UNAPPLIED_RESOLVED,
        entityType: 'order',
        entityId: orderId,
        orderId,
        data: {
          provider: found.provider,
          providerPaymentId: found.providerPaymentId,
          amountMinor: found.amountMinor,
        },
      });
    });
  }

  private async onLockedOrder(
    orderId: string,
    operation: (tx: Transaction, order: LockedOrder) => Promise<void>,
  ): Promise<OrderDto> {
    const { organizationId } = this.tenant.require();
    // A devolução pelo provedor é uma chamada de rede dentro da transação: o prazo é maior.
    await this.prisma.$transaction(
      async (tx) => {
        await operation(tx, await lockOrder(tx, organizationId, orderId));
        await recalculateOrder(tx, orderId);
      },
      { timeout: 20_000 },
    );
    return this.reader.get(orderId);
  }

  /** Verdadeiro quando esta mesma operação já foi registrada; a repetição não faz nada. */
  private async isRepeated(
    tx: Transaction,
    idempotencyKey: string,
    orderId: string,
    amountMinor: bigint,
  ): Promise<boolean> {
    const existing = await tx.payment.findFirst({ where: { idempotencyKey } });
    if (!existing) return false;
    if (existing.orderId !== orderId || existing.amountMinor !== amountMinor) {
      throw conflict('IDEMPOTENCY_CONFLICT');
    }
    return true;
  }

  private find(order: LockedOrder, paymentId: string) {
    const payment = order.payments.find((item) => item.id === paymentId);
    if (!payment) throw new NotFoundException();
    return payment;
  }
}
