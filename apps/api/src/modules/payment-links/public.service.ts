import { randomUUID } from 'node:crypto';
import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { CheckoutDto, PublicPaymentPageDto } from '@ordely/contracts';
import {
  type PaymentProvider,
  currencyExponent,
  isCurrencyCode,
  linkAmount,
  linkRefusal,
  providerPaymentMethod,
} from '@ordely/domain';
import { actionEmail } from '../../infrastructure/email-template.js';
import { ENV, type Env } from '../../infrastructure/env.js';
import { Mailer } from '../../infrastructure/mailer.js';
import { reportError } from '../../infrastructure/error-reporting.js';
import {
  InfinitePayApi,
  MercadoPagoApi,
  PaymentGatewayError,
} from '../../infrastructure/payment-gateways.js';
import { MarketQuotes } from '../../infrastructure/market-quotes.js';
import { TENANT_PRISMA, type TenantPrisma } from '../../infrastructure/tenant-prisma.js';
import { PublicTenant } from '../identity/public-tenant.js';
import { recalculateOrder, lockOrder } from '../orders/transaction.js';
import { UNAPPLIED } from '../orders/unapplied.js';
import { AuditLog } from '../platform/audit-log.service.js';
import { suggestedRates } from '../purchasing/currency.js';
import { connectionOf, mercadoPagoToken } from './connections.js';
import { LINK_CURRENCY, hashLinkToken } from './links.service.js';

const PROVIDER_NAMES: Record<PaymentProvider, string> = {
  mercadopago: 'Mercado Pago',
  infinitepay: 'InfinitePay',
  ton: 'Ton',
};

/** Só para o texto do e-mail: o valor exato está no pedido. */
const formatMoney = (amountMinor: bigint, currency: string) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(
    Number(amountMinor) / 10 ** (isCurrencyCode(currency) ? currencyExponent(currency) : 2),
  );

/** O que o provedor confirmou, já conferido na API dele. */
interface Settlement {
  provider: PaymentProvider;
  checkoutId: string;
  /** Identificador do pagamento no provedor: a chave que impede a baixa em dobro. */
  paymentId: string;
  approved: boolean;
  amountMinor: bigint;
  /** Quanto o provedor já devolveu ao cliente deste pagamento, somando tudo. */
  refundedMinor: bigint;
  method: 'pix' | 'card' | 'transfer' | 'other';
  paidAt: Date;
}

/**
 * O link visto pelo cliente, sem sessão, e os avisos dos provedores. Nada do que chega aqui é
 * confiável por si: o link se acha pelo hash do token, e cada aviso é conferido na API do
 * provedor, com a conta da loja, antes de virar pagamento.
 */
@Injectable()
export class PublicPaymentsService {
  private readonly logger = new Logger(PublicPaymentsService.name);

  constructor(
    @Inject(TENANT_PRISMA) private readonly prisma: TenantPrisma,
    private readonly publicTenant: PublicTenant,
    private readonly audit: AuditLog,
    private readonly mercadoPago: MercadoPagoApi,
    private readonly infinitePay: InfinitePayApi,
    @Inject(ENV) private readonly env: Env,
    private readonly mailer: Mailer,
    private readonly quotes: MarketQuotes,
  ) {}

  async page(token: string): Promise<PublicPaymentPageDto> {
    const link = await this.find(token);
    const { order, organization } = link;
    const balance = order.totalMinor - order.paidMinor;
    const refusal = linkRefusal({
      revoked: Boolean(link.revokedAt),
      lifecycle: order.lifecycle,
      balanceMinor: balance,
      externalMinor: link.externalUrl ? link.amountMinor : null,
    });
    await this.quotes.ensureFresh(this.prisma);
    const usdRate = (await suggestedRates(this.prisma))['USD'] ?? null;
    return {
      usdRate,
      store: {
        name: organization.name,
        phone: organization.contactPhone,
        email: organization.contactEmail,
        address: organization.address,
        logoUrl: organization.logo ? `/api/v1/public/payment-links/${token}/logo` : null,
      },
      order: {
        number: order.number,
        customerFirstName: order.customer.name.trim().split(/\s+/)[0] ?? '',
        currency: order.currency,
        confirmedAt: order.confirmedAt?.toISOString() ?? null,
        expectedDate: order.expectedFulfillmentDate?.toISOString().slice(0, 10) ?? null,
        fulfillmentStatus: order.fulfillmentStatus,
        items: order.items.map((item, index) => ({
          name: item.productName,
          quantity: item.quantity,
          unitPriceMinor: String(item.unitPriceMinor),
          totalMinor: String(item.unitPriceMinor * BigInt(item.quantity)),
          photoUrl: item.product.photo
            ? `/api/v1/public/payment-links/${token}/items/${index}/photo`
            : null,
        })),
        payments: order.payments.map((payment) => ({
          paidAt: payment.paidAt.toISOString(),
          method: payment.method,
          amountMinor: String(payment.amountMinor),
          transactionId: payment.transactionId,
        })),
        subtotalMinor: String(order.subtotalMinor),
        discountMinor: String(order.discountMinor),
        feeMinor: String(order.feeMinor),
        totalMinor: String(order.totalMinor),
        paidMinor: String(order.paidMinor),
        balanceMinor: String(balance > 0n ? balance : 0n),
      },
      amountMinor: String(balance > 0n ? linkAmount(balance, link.amountMinor) : 0n),
      provider: link.provider as PaymentProvider,
      refusal,
    };
  }

  async logo(token: string): Promise<{ contentType: string; data: Uint8Array }> {
    const link = await this.find(token);
    if (!link.organization.logo) throw new NotFoundException();
    return link.organization.logo;
  }

  /** A foto do produto de um item do pedido, pela posição dele na página. */
  async itemPhoto(
    token: string,
    index: number,
  ): Promise<{ contentType: string; data: Uint8Array }> {
    const link = await this.find(token);
    const item = link.order.items[index];
    const photo = item?.product.photo
      ? await this.prisma.productPhoto.findFirst({ where: { productId: item.product.id } })
      : null;
    if (!photo) throw new NotFoundException();
    return photo;
  }

  /**
   * Leva o cliente à página do provedor, cobrando o valor de agora. A página já criada é
   * reaproveitada enquanto o valor for o mesmo, para dois cliques não abrirem duas cobranças.
   */
  async checkout(token: string): Promise<CheckoutDto> {
    const link = await this.find(token);
    const { order, organization } = link;
    const balance = order.totalMinor - order.paidMinor;
    const refusal = linkRefusal({
      revoked: Boolean(link.revokedAt),
      lifecycle: order.lifecycle,
      balanceMinor: balance,
      externalMinor: link.externalUrl ? link.amountMinor : null,
    });
    if (refusal || order.currency !== LINK_CURRENCY) {
      throw new ConflictException({
        code: 'PAYMENT_LINK_CLOSED',
        message: 'Este link não recebe pagamento agora.',
      });
    }
    const amountMinor = linkAmount(balance, link.amountMinor);
    const provider = link.provider as PaymentProvider;

    // O Ton não cria cobrança por API: o cliente segue para o link que a loja colou.
    if (provider === 'ton') {
      await connectionOf(this.prisma, 'ton');
      return { url: link.externalUrl! };
    }

    const reusable = await this.prisma.paymentCheckout.findFirst({
      where: { linkId: link.id, amountMinor, provider },
      orderBy: { createdAt: 'desc' },
    });
    if (reusable) return { url: reusable.url };

    const checkoutId = randomUUID();
    const title = `Pedido #${order.number} · ${organization.name}`.slice(0, 120);
    const backUrl = `${this.env.APP_URL}/p/${token}?retorno=1`;
    const webhookUrl = `${this.env.APP_URL}/api/v1/webhooks/${provider}/${checkoutId}`;
    const { url } =
      provider === 'mercadopago'
        ? await this.mercadoPago.createPreference(
            await mercadoPagoToken(this.prisma, this.mercadoPago, this.env),
            {
              reference: checkoutId,
              title,
              amountMinor,
              currency: order.currency,
              notificationUrl: webhookUrl,
              backUrl,
            },
          )
        : await this.infinitePay.createLink({
            handle: (await connectionOf(this.prisma, 'infinitepay')).account,
            reference: checkoutId,
            description: title,
            amountMinor,
            webhookUrl,
            redirectUrl: backUrl,
          });
    await this.prisma.paymentCheckout.create({
      data: {
        id: checkoutId,
        organizationId: link.organizationId,
        linkId: link.id,
        provider,
        amountMinor,
        currency: order.currency,
        url,
      },
    });
    return { url };
  }

  /** Aviso do Mercado Pago: só o id do pagamento importa, e ele é lido na conta da loja. */
  async mercadoPagoNotice(checkoutId: string, paymentId: string | undefined): Promise<void> {
    const checkout = await this.checkoutOf(checkoutId, 'mercadopago');
    if (!checkout || !paymentId) return;
    let payment: Awaited<ReturnType<MercadoPagoApi['payment']>>;
    try {
      const token = await mercadoPagoToken(this.prisma, this.mercadoPago, this.env);
      payment = await this.mercadoPago.payment(token, paymentId);
    } catch (error) {
      // Pagamento de outra conta ou inexistente: nada a fazer. Falha de rede: o provedor repete.
      if (error instanceof PaymentGatewayError && error.status < 500) return;
      throw error;
    }
    if (payment.externalReference !== checkoutId || payment.currency !== checkout.currency) return;
    const refunded =
      payment.status === 'charged_back' ? payment.transactionAmount : payment.refundedAmount;
    await this.settle({
      provider: 'mercadopago',
      checkoutId,
      paymentId: payment.id,
      approved: ['approved', 'refunded', 'charged_back'].includes(payment.status),
      amountMinor: BigInt(Math.round(payment.transactionAmount * 100)),
      refundedMinor: BigInt(Math.round(refunded * 100)),
      method: providerPaymentMethod('mercadopago', {
        type: payment.paymentTypeId,
        method: payment.paymentMethodId,
      }),
      paidAt: payment.approvedAt ? new Date(payment.approvedAt) : new Date(),
    });
  }

  /** Aviso da InfinitePay: não é assinado, então vale só o que `payment_check` confirmar. */
  async infinitePayNotice(
    checkoutId: string,
    notice: { transactionNsu?: string; slug?: string },
  ): Promise<void> {
    const checkout = await this.checkoutOf(checkoutId, 'infinitepay');
    if (!checkout || !notice.transactionNsu || !notice.slug) return;
    const { account: handle } = await connectionOf(this.prisma, 'infinitepay');
    const check = await this.infinitePay.check({
      handle,
      reference: checkoutId,
      transactionNsu: notice.transactionNsu,
      slug: notice.slug,
    });
    if (!check.paid) return;
    await this.settle({
      provider: 'infinitepay',
      checkoutId,
      paymentId: notice.transactionNsu,
      approved: true,
      // O valor cobrado, sem os juros que o cliente pagou à parte no parcelamento.
      amountMinor:
        check.amountMinor < checkout.amountMinor ? check.amountMinor : checkout.amountMinor,
      refundedMinor: 0n,
      method: providerPaymentMethod('infinitepay', { type: check.captureMethod }),
      paidAt: new Date(),
    });
  }

  /**
   * Dá a baixa no pedido, como a pessoa que criou o link. O mesmo pagamento do provedor vira um
   * pagamento só, e uma devolução no provedor vira estorno. Dinheiro que não cabe no pedido
   * (cancelado ou já quitado por outro meio) não é lançado: fica na auditoria e no Sentry para a
   * loja devolver ao cliente.
   */
  private async settle(settlement: Settlement): Promise<void> {
    const checkout = await this.prisma.paymentCheckout.findFirstOrThrow({
      where: { id: settlement.checkoutId },
      include: { link: true },
    });
    const { organizationId, link } = checkout;
    const key = `${settlement.provider}:${settlement.paymentId}`;
    const source = PROVIDER_NAMES[settlement.provider];
    let unapplied: { orderId: string; orderNumber: number; currency: string } | null = null;

    await this.prisma.$transaction(async (tx) => {
      const order = await lockOrder(tx, organizationId, link.orderId);
      let recorded = order.payments.find((payment) => payment.idempotencyKey === key);

      if (settlement.approved && !recorded) {
        const balance = order.totalMinor - order.paidMinor;
        if (order.lifecycle !== 'confirmed' || settlement.amountMinor > balance) {
          // O provedor repete o aviso: o mesmo pagamento entra uma vez só, e avisa uma vez só.
          const known = await tx.auditEvent.findFirst({
            where: {
              orderId: order.id,
              action: UNAPPLIED,
              data: { path: ['providerPaymentId'], equals: settlement.paymentId },
            },
            select: { id: true },
          });
          if (known) return;
          await this.audit.record(tx, {
            organizationId,
            actorUserId: null,
            action: UNAPPLIED,
            entityType: 'payment_link',
            entityId: link.id,
            orderId: order.id,
            data: {
              provider: settlement.provider,
              providerPaymentId: settlement.paymentId,
              amountMinor: String(settlement.amountMinor),
            },
          });
          reportError(new Error('Pagamento pelo link não coube no pedido'), {
            requestId: key,
            route: `webhook ${settlement.provider}`,
          });
          unapplied = { orderId: order.id, orderNumber: order.number, currency: order.currency };
          return;
        }
        recorded = await tx.payment.create({
          data: {
            organizationId,
            orderId: order.id,
            amountMinor: settlement.amountMinor,
            currency: order.currency,
            method: settlement.method,
            paidAt: settlement.paidAt,
            notes: `Pago pelo link (${source})`,
            transactionId: settlement.paymentId,
            idempotencyKey: key,
            recordedById: link.createdById,
          },
        });
        await this.audit.record(tx, {
          organizationId,
          actorUserId: null,
          action: 'payment.recorded',
          entityType: 'payment',
          entityId: recorded.id,
          orderId: order.id,
          data: {
            amountMinor: String(settlement.amountMinor),
            method: settlement.method,
            via: 'payment_link',
            provider: settlement.provider,
          },
        });
      }

      if (!recorded || settlement.refundedMinor <= 0n) {
        await recalculateOrder(tx, order.id);
        return;
      }
      const alreadyRefunded = order.payments
        .filter((payment) => payment.refundOfPaymentId === recorded.id)
        .reduce((sum, payment) => sum - payment.amountMinor, 0n);
      const refund =
        (settlement.refundedMinor < recorded.amountMinor
          ? settlement.refundedMinor
          : recorded.amountMinor) - alreadyRefunded;
      if (refund <= 0n) {
        await recalculateOrder(tx, order.id);
        return;
      }
      const created = await tx.payment.create({
        data: {
          organizationId,
          orderId: order.id,
          amountMinor: -refund,
          currency: order.currency,
          method: recorded.method,
          paidAt: new Date(),
          notes: `Devolvido pelo ${source}`,
          transactionId: settlement.paymentId,
          refundOfPaymentId: recorded.id,
          idempotencyKey: `${key}:refund:${alreadyRefunded + refund}`,
          recordedById: link.createdById,
        },
      });
      await this.audit.record(tx, {
        organizationId,
        actorUserId: null,
        action: 'payment.refunded',
        entityType: 'payment',
        entityId: created.id,
        orderId: order.id,
        data: {
          amountMinor: String(refund),
          refundOfPaymentId: recorded.id,
          via: 'payment_link',
          provider: settlement.provider,
        },
      });
      await recalculateOrder(tx, order.id);
    });
    this.logger.log({ provider: settlement.provider, key }, 'payment link notice settled');
    if (unapplied) await this.warnOwners(unapplied, settlement);
  }

  /**
   * Avisa os proprietários do dinheiro que entrou e não coube no pedido. Falhar no envio não
   * desfaz nada: o aviso também fica na tela do pedido até alguém marcar como resolvido.
   */
  private async warnOwners(
    order: { orderId: string; orderNumber: number; currency: string },
    settlement: Settlement,
  ): Promise<void> {
    try {
      const owners = await this.prisma.membership.findMany({
        where: { role: 'owner', deactivatedAt: null },
        select: { user: { select: { email: true } } },
      });
      const amount = formatMoney(settlement.amountMinor, order.currency);
      for (const { user } of owners) {
        await this.mailer.send(
          actionEmail(this.env.APP_URL, {
            to: user.email,
            subject: `Pagamento pelo link não entrou no pedido #${order.orderNumber}`,
            title: 'Um pagamento precisa de você',
            message:
              'O cliente pagou pelo link, mas o pedido estava cancelado ou já quitado. O valor não foi lançado: devolva ao cliente pelo provedor ou acerte com ele.',
            details: [
              { label: 'Pedido', value: `#${order.orderNumber}` },
              { label: 'Valor', value: amount },
              { label: 'Provedor', value: PROVIDER_NAMES[settlement.provider] },
              { label: 'Pagamento', value: settlement.paymentId },
            ],
            action: {
              label: 'Abrir o pedido',
              url: `${this.env.APP_URL}/pedidos/${order.orderId}`,
            },
            note: 'O aviso fica no pedido até alguém da loja marcar como resolvido.',
          }),
        );
      }
    } catch (error) {
      reportError(error, { requestId: settlement.paymentId, route: 'payment link owner warning' });
    }
  }

  /** O link do token, com a loja dele ativada no contexto. */
  private async find(token: string) {
    const found = await this.publicTenant.forLink(hashLinkToken(token));
    if (!found) throw new NotFoundException();
    const link = await this.prisma.paymentLink.findFirst({
      where: { id: found.linkId },
      include: {
        order: {
          include: {
            items: {
              orderBy: { position: 'asc' },
              // Só se há foto: os bytes vêm na rota da foto.
              include: {
                product: { select: { id: true, photo: { select: { updatedAt: true } } } },
              },
            },
            payments: { orderBy: { paidAt: 'asc' } },
            customer: true,
          },
        },
        organization: { include: { logo: true } },
      },
    });
    if (!link) throw new NotFoundException();
    return link;
  }

  /** O checkout do aviso, com a loja dele ativada no contexto; `null` se não for nosso. */
  private async checkoutOf(checkoutId: string, provider: PaymentProvider) {
    if (!(await this.publicTenant.forCheckout(checkoutId, provider))) return null;
    return this.prisma.paymentCheckout.findFirst({ where: { id: checkoutId } });
  }
}
