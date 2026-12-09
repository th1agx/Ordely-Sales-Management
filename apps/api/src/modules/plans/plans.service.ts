import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { type SubscriptionDto, catalogToDto } from '@ordely/contracts';
import { ordersLimit } from '@ordely/domain';
import { businessMonth, monthInstants } from '../../infrastructure/business-time.js';
import { TenantContext } from '../../infrastructure/tenant-context.js';
import { TENANT_PRISMA, type TenantPrisma } from '../../infrastructure/tenant-prisma.js';
import { PlanCatalogReader } from '../identity/plan-catalog.js';
import { stateOf } from '../identity/subscription-access.js';
import { billingActive } from './billing.js';

const paymentRequired = (code: string, message: string) =>
  new HttpException({ code, message }, HttpStatus.PAYMENT_REQUIRED);

const iso = (date: Date | null) => date?.toISOString() ?? null;

/** Limites e uso do plano da loja (PRODUCT §6.12), aplicados no servidor. */
/** A transação de quem ocupa um lugar no plano: a conferência e a gravação vão juntas. */
export type PlanTransaction = Parameters<Parameters<TenantPrisma['$transaction']>[0]>[0];

@Injectable()
export class PlansService {
  constructor(
    @Inject(TENANT_PRISMA) private readonly prisma: TenantPrisma,
    private readonly tenant: TenantContext,
    // O catálogo é da plataforma, não de uma loja.
    private readonly catalog: PlanCatalogReader,
  ) {}

  private state() {
    return this.prisma.subscription.findUnique({ where: { organizationId: this.organizationId } });
  }

  private get organizationId() {
    return this.tenant.require().organizationId;
  }

  private async usage(now: Date) {
    const [people, pendingInvitations, ordersThisMonth] = await Promise.all([
      this.prisma.membership.count({ where: { deactivatedAt: null } }),
      this.prisma.invitation.count({
        where: { acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
      }),
      // Conta o pedido que foi confirmado no mês, mesmo que depois tenha sido cancelado.
      this.prisma.order.count({ where: { confirmedAt: monthInstants(businessMonth(now)) } }),
    ]);
    return { people, pendingInvitations, ordersThisMonth };
  }

  async subscription(now = new Date()): Promise<SubscriptionDto> {
    const { access } = this.tenant.require();
    const state = stateOf(await this.state());
    const usage = await this.usage(now);
    const limit = ordersLimit(
      usage.ordersThisMonth,
      access.ordersPerMonth,
      state.ordersLimitExceededAt,
      now,
      access.graceDays,
    );
    const pilot = state.status === 'pilot';
    return {
      plan: state.plan,
      status: state.status,
      mode: access.mode,
      features: [...access.features],
      planName: pilot ? 'Gratuito' : access.plan.name,
      priceMonthlyMinor: pilot ? null : String(access.plan.priceMonthlyMinor),
      trialEndsAt: iso(state.trialEndsAt),
      periodEndsAt: iso(state.periodEndsAt),
      pastDueSince: iso(state.pastDueSince),
      readOnlyFrom: iso(access.readOnlyFrom),
      limits: { people: access.people, ordersPerMonth: access.ordersPerMonth },
      usage,
      ordersLimit: {
        level: limit.level,
        percent: limit.percent,
        blockedFrom: iso(limit.blockedFrom),
      },
      // Sem provedor de cobrança (T4) não há como assinar, trocar de plano nem cancelar.
      billingActive: billingActive(),
      catalog: catalogToDto(await this.catalog.load()),
    };
  }

  /**
   * Cabe mais uma pessoa? Conta quem está na loja e os convites que ainda valem. `replacing` é o
   * e-mail de um convite que o novo substitui: ele não ocupa dois lugares.
   */
  async assertRoomForPerson(
    tx: PlanTransaction,
    replacing?: string,
    now = new Date(),
  ): Promise<void> {
    const { people: limit } = this.tenant.require().access;
    if (limit === null) return;
    // Dois convites juntos não ocupam o último lugar duas vezes: quem chega depois espera o
    // primeiro terminar a transação e já conta o convite dele.
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(hashtextextended(${`plan-people:${this.organizationId}`}, 0))`;
    const [active, pending] = await Promise.all([
      tx.membership.count({ where: { deactivatedAt: null } }),
      tx.invitation.count({
        where: {
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
          ...(replacing ? { NOT: { email: replacing } } : {}),
        },
      }),
    ]);
    if (active + pending + 1 > limit) {
      throw paymentRequired(
        'PLAN_LIMIT_PEOPLE',
        limit === 1
          ? 'O plano da loja é de uma pessoa. Troque de plano para convidar outras.'
          : `O plano da loja permite ${limit} pessoas, contando os convites em aberto.`,
      );
    }
  }

  /**
   * Pode confirmar mais um pedido neste mês? Passou do limite, o sistema pede a troca de plano;
   * sete dias depois, deixa de criar pedidos novos até o mês virar ou o plano mudar.
   */
  async assertCanConfirmOrder(now = new Date()): Promise<void> {
    const { ordersPerMonth: limit, graceDays } = this.tenant.require().access;
    if (limit === null) return;
    const state = stateOf(await this.state());
    const { ordersThisMonth } = await this.usage(now);
    const level = ordersLimit(
      ordersThisMonth,
      limit,
      state.ordersLimitExceededAt,
      now,
      graceDays,
    ).level;
    // O momento em que a loja passou do limite fica guardado, para os sete dias contarem.
    const over = ordersThisMonth >= limit;
    if (over !== (state.ordersLimitExceededAt !== null)) {
      await this.prisma.subscription.update({
        where: { organizationId: this.organizationId },
        data: { ordersLimitExceededAt: over ? now : null },
      });
    }
    if (level === 'blocked') {
      throw paymentRequired(
        'PLAN_LIMIT_ORDERS',
        `A loja chegou ao limite de ${limit} pedidos por mês do plano. Troque de plano para criar mais.`,
      );
    }
  }
}
