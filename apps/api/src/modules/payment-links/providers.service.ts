import { createHmac, timingSafeEqual } from 'node:crypto';
import { ConflictException, Inject, Injectable } from '@nestjs/common';
import type { InfinitePayInput, PaymentProvidersDto } from '@ordely/contracts';
import { type PaymentProvider, infinitePayHandle } from '@ordely/domain';
import { ENV, type Env } from '../../infrastructure/env.js';
import { MercadoPagoApi } from '../../infrastructure/payment-gateways.js';
import { TenantContext } from '../../infrastructure/tenant-context.js';
import { TENANT_PRISMA, type TenantPrisma } from '../../infrastructure/tenant-prisma.js';
import { ValidationFailed } from '../../infrastructure/zod.pipe.js';
import { PublicTenant } from '../identity/public-tenant.js';
import { AuditLog } from '../platform/audit-log.service.js';
import { providerMissing, sealTokens } from './connections.js';

/** A autorização no Mercado Pago precisa voltar em poucos minutos. */
const STATE_TTL_MS = 15 * 60 * 1000;

export const mercadoPagoCallbackPath = '/api/v1/payment-providers/mercadopago/callback';

/**
 * As contas de recebimento da loja. Só o Proprietário conecta e desconecta: é para onde vai o
 * dinheiro dos clientes.
 */
@Injectable()
export class PaymentProvidersService {
  constructor(
    @Inject(TENANT_PRISMA) private readonly prisma: TenantPrisma,
    private readonly publicTenant: PublicTenant,
    private readonly tenant: TenantContext,
    private readonly audit: AuditLog,
    private readonly mercadoPago: MercadoPagoApi,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async view(): Promise<PaymentProvidersDto> {
    const [organization, connections] = await Promise.all([
      this.prisma.organization.findFirstOrThrow({ select: { activePaymentProvider: true } }),
      this.prisma.paymentConnection.findMany(),
    ]);
    const of = (provider: PaymentProvider) =>
      connections.find((connection) => connection.provider === provider) ?? null;
    const mp = of('mercadopago');
    const ip = of('infinitepay');
    return {
      active: (organization.activePaymentProvider as PaymentProvider | null) ?? null,
      mercadopago: {
        available: this.mercadoPago.available,
        connected: Boolean(mp),
        account: mp?.account ?? null,
      },
      infinitepay: { connected: Boolean(ip), handle: ip?.account ?? null },
      ton: { connected: Boolean(of('ton')) },
    };
  }

  async connectInfinitePay({ handle: typed }: InfinitePayInput): Promise<PaymentProvidersDto> {
    const handle = infinitePayHandle(typed);
    if (!handle) {
      throw new ValidationFailed([
        { path: 'handle', message: 'Use a InfiniteTag como aparece no app, sem espaços.' },
      ]);
    }
    return this.connect('infinitepay', handle);
  }

  /** O Ton não tem API pública: conectar só diz que os links novos são colados do app dele. */
  connectTon(): Promise<PaymentProvidersDto> {
    return this.connect('ton', 'ton');
  }

  /** Conexão sem segredo: basta o nome da conta. */
  private async connect(
    provider: 'infinitepay' | 'ton',
    account: string,
  ): Promise<PaymentProvidersDto> {
    const { organizationId, userId } = this.tenant.require();
    await this.prisma.$transaction(async (tx) => {
      await tx.paymentConnection.upsert({
        where: { organizationId_provider: { organizationId, provider } },
        create: { organizationId, provider, account, connectedById: userId },
        update: { account, connectedById: userId, connectedAt: new Date() },
      });
      await tx.organization.updateMany({
        where: { activePaymentProvider: null },
        data: { activePaymentProvider: provider },
      });
      await this.audit.record(tx, {
        organizationId,
        actorUserId: userId,
        action: 'payment_provider.connected',
        entityType: 'organization',
        entityId: organizationId,
        data: { provider, account },
      });
    });
    return this.view();
  }

  /** O endereço de autorização no Mercado Pago, com um `state` assinado que volta no retorno. */
  mercadoPagoAuthorization(): { url: string } {
    if (!this.mercadoPago.available) {
      throw new ConflictException({
        code: 'MERCADOPAGO_UNAVAILABLE',
        message: 'A conexão com o Mercado Pago ainda não está disponível.',
      });
    }
    const { organizationId, userId } = this.tenant.require();
    const payload = Buffer.from(
      JSON.stringify({ o: organizationId, u: userId, e: Date.now() + STATE_TTL_MS }),
    ).toString('base64url');
    return {
      url: this.mercadoPago.authorizationUrl(
        `${payload}.${this.sign(payload)}`,
        this.callbackUrl(),
      ),
    };
  }

  /**
   * Volta do Mercado Pago, no navegador de quem autorizou. A organização e a pessoa vêm do
   * `state` assinado; a pessoa ainda precisa ser Proprietária da loja. Devolve para onde ir.
   */
  async completeMercadoPago(code: string | undefined, state: string | undefined): Promise<string> {
    const back = (result: string) => `${this.env.APP_URL}/configuracoes?mercadopago=${result}`;
    const [payload = '', signature = ''] = (state ?? '').split('.');
    const expected = this.sign(payload);
    if (
      !code ||
      signature.length !== expected.length ||
      !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
    ) {
      return back('erro');
    }
    const {
      o: organizationId,
      u: userId,
      e: expires,
    } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      o: string;
      u: string;
      e: number;
    };
    if (Date.now() > expires) return back('expirado');
    if (!(await this.publicTenant.forOwner(organizationId, userId))) return back('erro');

    let tokens: Awaited<ReturnType<MercadoPagoApi['exchangeCode']>>;
    try {
      tokens = await this.mercadoPago.exchangeCode(code, this.callbackUrl());
    } catch {
      return back('erro');
    }
    const secret = sealTokens(
      { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken },
      this.env,
      organizationId,
    );
    const expiresAt = new Date(Date.now() + tokens.expiresIn * 1000);
    await this.prisma.$transaction(async (tx) => {
      await tx.paymentConnection.upsert({
        where: { organizationId_provider: { organizationId, provider: 'mercadopago' } },
        create: {
          organizationId,
          provider: 'mercadopago',
          account: tokens.userId,
          secret,
          expiresAt,
          connectedById: userId,
        },
        update: {
          account: tokens.userId,
          secret,
          expiresAt,
          connectedById: userId,
          connectedAt: new Date(),
        },
      });
      await tx.organization.updateMany({
        where: { id: organizationId, activePaymentProvider: null },
        data: { activePaymentProvider: 'mercadopago' },
      });
      await this.audit.record(tx, {
        organizationId,
        actorUserId: userId,
        action: 'payment_provider.connected',
        entityType: 'organization',
        entityId: organizationId,
        data: { provider: 'mercadopago', account: tokens.userId },
      });
    });
    return back('conectado');
  }

  async setActive(provider: PaymentProvider): Promise<PaymentProvidersDto> {
    const { organizationId, userId } = this.tenant.require();
    await this.prisma.$transaction(async (tx) => {
      const connected = await tx.paymentConnection.findFirst({ where: { provider } });
      if (!connected) throw providerMissing();
      await tx.organization.update({
        where: { id: organizationId },
        data: { activePaymentProvider: provider },
      });
      await this.audit.record(tx, {
        organizationId,
        actorUserId: userId,
        action: 'payment_provider.activated',
        entityType: 'organization',
        entityId: organizationId,
        data: { provider },
      });
    });
    return this.view();
  }

  /** Os links desse provedor param de aceitar pagamento; os já recebidos ficam como estão. */
  async disconnect(provider: PaymentProvider): Promise<PaymentProvidersDto> {
    const { organizationId, userId } = this.tenant.require();
    await this.prisma.$transaction(async (tx) => {
      await tx.paymentConnection.deleteMany({ where: { provider } });
      const other = await tx.paymentConnection.findFirst({ select: { provider: true } });
      await tx.organization.updateMany({
        where: { activePaymentProvider: provider },
        data: { activePaymentProvider: other?.provider ?? null },
      });
      await this.audit.record(tx, {
        organizationId,
        actorUserId: userId,
        action: 'payment_provider.disconnected',
        entityType: 'organization',
        entityId: organizationId,
        data: { provider },
      });
    });
    return this.view();
  }

  private callbackUrl(): string {
    return `${this.env.APP_URL}${mercadoPagoCallbackPath}`;
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.env.AUTH_SECRET)
      .update(`mercadopago-state:${payload}`)
      .digest('base64url');
  }
}
