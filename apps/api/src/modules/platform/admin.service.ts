import { Injectable, NotFoundException } from '@nestjs/common';
import type { AdminSubscriptionDto, AdminSubscriptionUpdate } from '@ordely/contracts';
import { entitlements } from '@ordely/domain';
import { PrismaService } from '../../infrastructure/prisma.service.js';
import { loadPlanCatalog } from '../identity/plan-catalog.js';
import { stateOf } from '../identity/subscription-access.js';
import { AuditLog } from './audit-log.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const date = (value: string | null | undefined) => (value ? new Date(value) : value);

/**
 * A administração da plataforma: quem assina, em que plano e em que situação. Nunca toca nos
 * dados comerciais das lojas (pedidos, clientes, valores): lê só a assinatura e o contato do dono.
 */
@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
  ) {}

  async list(now = new Date()): Promise<AdminSubscriptionDto[]> {
    const organizations = await this.prisma.organization.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        createdAt: true,
        subscription: true,
        memberships: {
          where: { deactivatedAt: null },
          orderBy: { createdAt: 'asc' },
          select: { role: true, user: { select: { name: true, email: true } } },
        },
      },
    });
    const catalog = await loadPlanCatalog(this.prisma);
    return organizations.map((organization) => {
      const state = stateOf(organization.subscription);
      const owner = organization.memberships.find((member) => member.role === 'owner');
      return {
        organizationId: organization.id,
        name: organization.name,
        ownerName: owner?.user.name ?? null,
        ownerEmail: owner?.user.email ?? null,
        plan: state.plan,
        status: state.status,
        mode: entitlements(state, now, catalog).mode,
        trialEndsAt: state.trialEndsAt?.toISOString() ?? null,
        periodEndsAt: state.periodEndsAt?.toISOString() ?? null,
        pastDueSince: state.pastDueSince?.toISOString() ?? null,
        people: organization.memberships.length,
        createdAt: organization.createdAt.toISOString(),
      };
    });
  }

  /** Ajuste manual: um piloto, uma cortesia, um pagamento que o provedor ainda não avisou. */
  async update(
    organizationId: string,
    input: AdminSubscriptionUpdate,
    adminUserId: string,
    now = new Date(),
  ): Promise<AdminSubscriptionDto> {
    const current = await this.prisma.subscription.findUnique({ where: { organizationId } });
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true },
    });
    if (!organization) throw new NotFoundException();
    const status = input.status ?? current?.status ?? 'pilot';
    const { trialDays } = await loadPlanCatalog(this.prisma);
    const data = {
      ...(input.plan ? { plan: input.plan } : {}),
      status,
      // Cada situação traz as datas que fazem sentido e zera as que não fazem.
      trialEndsAt:
        status === 'trialing'
          ? (date(input.trialEndsAt) ??
            current?.trialEndsAt ??
            new Date(now.getTime() + trialDays * DAY_MS))
          : null,
      pastDueSince:
        status === 'past_due' ? (date(input.pastDueSince) ?? current?.pastDueSince ?? now) : null,
      periodEndsAt:
        status === 'active' || status === 'canceled'
          ? (date(input.periodEndsAt) ?? current?.periodEndsAt ?? null)
          : null,
    };
    // A mudança e os dois registros valem juntos: não há assinatura alterada sem autor.
    await this.prisma.$transaction(async (tx) => {
      const saved = await tx.subscription.upsert({
        where: { organizationId },
        create: { organizationId, ...data },
        update: data,
      });
      await this.audit.record(tx, {
        organizationId,
        actorUserId: adminUserId,
        action: 'subscription.changed',
        entityType: 'subscription',
        entityId: organizationId,
        data: { by: 'platform_admin', plan: input.plan ?? null, status },
      });
      await tx.adminAccessLog.create({
        data: {
          actorUserId: adminUserId,
          action: 'subscription.changed',
          targetOrganizationId: organizationId,
          data: {
            before: current ? { plan: current.plan, status: current.status } : null,
            after: { plan: saved.plan, status: saved.status },
          },
        },
      });
    });
    const [updated] = (await this.list(now)).filter((row) => row.organizationId === organizationId);
    return updated!;
  }
}
