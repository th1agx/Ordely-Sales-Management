import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { IncomingHttpHeaders } from 'node:http';
import { fromNodeHeaders } from 'better-auth/node';
import type { MeDto, OrganizationDto, OrganizationInput } from '@ordely/contracts';
import { entitlements } from '@ordely/domain';
import { ENV, type Env } from '../../infrastructure/env.js';
import { PrismaService } from '../../infrastructure/prisma.service.js';
import { AuditLog } from '../platform/audit-log.service.js';
import type { AuthenticatedSession } from './access.js';
import { AUTH, type Auth, LAST_OWNER_MESSAGE, isLastOwner } from './auth.js';
import { organizationSelect, toOrganizationDto } from './organization-view.js';
import { isPlatformAdmin } from './platform-admin.js';
import { loadPlanCatalog } from './plan-catalog.js';
import { stateOf } from './subscription-access.js';

/** Operações do próprio usuário, antes de existir uma organização ativa. */
@Injectable()
export class AccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    @Inject(ENV) private readonly env: Env,
    @Inject(AUTH) private readonly auth: Auth,
  ) {}

  /**
   * Pede a exclusão da própria conta: confere antes se alguma loja ficaria sem Proprietário e,
   * se não, manda o link de confirmação ao e-mail. Só o link apaga.
   */
  async requestDeletion(session: AuthenticatedSession, headers: IncomingHttpHeaders) {
    if (await isLastOwner(this.prisma, session.user.id)) {
      throw new ConflictException({ code: 'LAST_OWNER', message: LAST_OWNER_MESSAGE });
    }
    await this.auth.api.deleteUser({
      body: { callbackURL: '/entrar?conta=excluida' },
      headers: fromNodeHeaders(headers),
    });
  }

  async me({ user, activeOrganizationId }: AuthenticatedSession): Promise<MeDto> {
    const memberships = await this.prisma.membership.findMany({
      where: { userId: user.id, deactivatedAt: null },
      include: { organization: { select: organizationSelect } },
      orderBy: { createdAt: 'asc' },
    });
    const subscriptions = await this.prisma.subscription.findMany({
      where: { organizationId: { in: memberships.map(({ organization }) => organization.id) } },
    });
    const account = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { twoFactorEnabled: true },
    });
    const now = new Date();
    const catalog = await loadPlanCatalog(this.prisma);
    const organizations = memberships.map(({ role, organization }) => {
      const state = stateOf(
        subscriptions.find((row) => row.organizationId === organization.id) ?? null,
      );
      const access = entitlements(state, now, catalog);
      return {
        ...toOrganizationDto(organization),
        role,
        subscription: {
          plan: state.plan,
          status: state.status,
          mode: access.mode,
          features: [...access.features],
        },
      };
    });
    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        twoFactorEnabled: account.twoFactorEnabled,
      },
      platformAdmin: isPlatformAdmin(this.env, user),
      organizations,
      activeOrganizationId: organizations.some((o) => o.id === activeOrganizationId)
        ? activeOrganizationId
        : null,
    };
  }

  async createOrganization(
    session: AuthenticatedSession,
    input: OrganizationInput,
  ): Promise<OrganizationDto> {
    return this.prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: input,
        select: organizationSelect,
      });
      await tx.membership.create({
        data: { organizationId: organization.id, userId: session.user.id, role: 'owner' },
      });
      // Sem cobrança ainda, toda loja nova é piloto: tudo liberado, sem limite.
      await tx.subscription.create({ data: { organizationId: organization.id } });
      await tx.session.update({
        where: { id: session.sessionId },
        data: { activeOrganizationId: organization.id },
      });
      await this.audit.record(tx, {
        organizationId: organization.id,
        actorUserId: session.user.id,
        action: 'organization.created',
        entityType: 'organization',
        entityId: organization.id,
      });
      return toOrganizationDto(organization);
    });
  }

  async switchOrganization(session: AuthenticatedSession, organizationId: string): Promise<void> {
    const membership = await this.prisma.membership.findUnique({
      where: { organizationId_userId: { organizationId, userId: session.user.id } },
    });
    // 404, e não 403: quem não é membro não descobre se a organização existe.
    if (!membership || membership.deactivatedAt) throw new NotFoundException();
    await this.prisma.session.update({
      where: { id: session.sessionId },
      data: { activeOrganizationId: organizationId },
    });
  }
}
