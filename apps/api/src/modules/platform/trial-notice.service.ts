import { Inject, Injectable, Logger } from '@nestjs/common';
import { type PlanId, TRIAL_NOTICE_DAYS, can } from '@ordely/domain';
import { actionEmail } from '../../infrastructure/email-template.js';
import { ENV, type Env } from '../../infrastructure/env.js';
import { Mailer } from '../../infrastructure/mailer.js';
import { PrismaService } from '../../infrastructure/prisma.service.js';
import { loadPlanCatalog } from '../identity/plan-catalog.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface TrialNoticeResult {
  /** Testes cujo aviso saiu para pelo menos um Proprietário. */
  readonly sent: number;
  /** Testes em que nenhum Proprietário recebeu: o aviso fica para a próxima rodada. */
  readonly failed: number;
}

const dateOf = (instant: Date) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'long' }).format(
    instant,
  );

/**
 * Avisa o Proprietário, por e-mail, de que a primeira cobrança está perto (PRODUCT §6.12). O
 * e-mail promete uma cobrança, então só sai com a cobrança ativa: `trialing` também nasce no
 * console da plataforma, sem cartão nenhum.
 *
 * Cada teste recebe um aviso só: o fim do teste avisado fica guardado, e um teste novo tem outro
 * fim. Quem chama (o agendamento diário) pode repetir a rodada sem enviar duas vezes.
 */
@Injectable()
export class TrialNoticeService {
  private readonly logger = new Logger(TrialNoticeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: Mailer,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async run({
    billingActive,
    now,
  }: {
    billingActive: boolean;
    now: Date;
  }): Promise<TrialNoticeResult> {
    if (!billingActive) return { sent: 0, failed: 0 };

    const due = await this.prisma.subscription.findMany({
      where: {
        status: 'trialing',
        trialEndsAt: { gt: now, lte: new Date(now.getTime() + TRIAL_NOTICE_DAYS * DAY_MS) },
      },
      include: { organization: { select: { name: true } } },
    });
    const catalog = await loadPlanCatalog(this.prisma);

    let sent = 0;
    let failed = 0;
    for (const subscription of due) {
      const endsAt = subscription.trialEndsAt!;
      if (subscription.trialNoticeFor?.getTime() === endsAt.getTime()) continue;

      // Reserva o aviso antes de enviar: duas rodadas juntas não mandam duas mensagens.
      const claimed = await this.prisma.subscription.updateMany({
        where: {
          organizationId: subscription.organizationId,
          status: 'trialing',
          trialEndsAt: endsAt,
          OR: [{ trialNoticeFor: null }, { trialNoticeFor: { not: endsAt } }],
        },
        data: { trialNoticeFor: endsAt },
      });
      if (claimed.count === 0) continue;

      const delivered = await this.notifyOwners(
        subscription.organizationId,
        subscription.organization.name,
        catalog.plans[subscription.plan as PlanId].name,
        endsAt,
      );
      if (delivered > 0) {
        sent += 1;
      } else {
        // Ninguém recebeu: devolve a reserva para a próxima rodada tentar de novo.
        await this.prisma.subscription.updateMany({
          where: { organizationId: subscription.organizationId, trialNoticeFor: endsAt },
          data: { trialNoticeFor: null },
        });
        failed += 1;
      }
    }
    return { sent, failed };
  }

  private async notifyOwners(
    organizationId: string,
    organizationName: string,
    planName: string,
    chargeOn: Date,
  ): Promise<number> {
    const memberships = await this.prisma.membership.findMany({
      where: { organizationId, deactivatedAt: null },
      include: { user: { select: { email: true, emailVerified: true } } },
    });
    const owners = memberships.filter(
      (membership) => can(membership.role, 'organization.own') && membership.user.emailVerified,
    );

    let delivered = 0;
    for (const { user } of owners) {
      try {
        await this.mailer.send(
          actionEmail(this.env.APP_URL, {
            to: user.email,
            subject: `A primeira cobrança da Ordely é em ${dateOf(chargeOn)}`,
            title: 'Seu teste está acabando',
            message:
              'O teste de 14 dias da sua loja termina em breve. Se você não cancelar, a primeira cobrança acontece na data abaixo, no cartão cadastrado.',
            details: [
              { label: 'Loja', value: organizationName },
              { label: 'Plano', value: planName },
              { label: 'Primeira cobrança', value: dateOf(chargeOn) },
            ],
            action: {
              label: 'Ver o plano ou cancelar',
              url: `${this.env.APP_URL}/configuracoes/plano`,
            },
            note: 'Cancelar antes dessa data não gera cobrança. O valor aparece na tela do plano.',
          }),
        );
        delivered += 1;
      } catch (error) {
        this.logger.warn(
          `Aviso de cobrança não enviado (loja ${organizationId}): ${String(error)}`,
        );
      }
    }
    return delivered;
  }
}
