import { Injectable } from '@nestjs/common';
import { type AdminPlansDto, type PlanCatalogDto, catalogToDto } from '@ordely/contracts';
import { FEATURES, type Feature, PLANS, PLAN_IDS } from '@ordely/domain';
import { PrismaService } from '../../infrastructure/prisma.service.js';
import { forgetPlanCatalog, loadPlanCatalog } from '../identity/plan-catalog.js';

const FEATURE_NAMES: Record<Feature, string> = {
  finance: 'Financeiro e lucro',
  paymentLink: 'Link de pagamento',
  accessProfiles: 'Perfis de acesso',
  siteOrders: 'Pedidos pelo site',
};
const reais = (minor: string) =>
  `R$ ${(Number(minor) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
const limit = (value: number | null) => value?.toLocaleString('pt-BR') ?? 'sem limite';

/** O que mudou, em frases, para o histórico. */
export function planChanges(before: PlanCatalogDto, after: PlanCatalogDto): string[] {
  const changes: string[] = [];
  const note = (what: string, from: string, to: string) => {
    if (from !== to) changes.push(`${what}: ${from} → ${to}`);
  };
  for (const id of PLAN_IDS) {
    const [a, b, name] = [before.plans[id], after.plans[id], PLANS[id].name];
    note(`${name}, preço`, reais(a.priceMonthlyMinor), reais(b.priceMonthlyMinor));
    note(`${name}, pessoas`, limit(a.people), limit(b.people));
    note(`${name}, pedidos por mês`, limit(a.ordersPerMonth), limit(b.ordersPerMonth));
    for (const feature of FEATURES) {
      const has = (list: Feature[]) => (list.includes(feature) ? 'inclui' : 'não inclui');
      note(`${name}, ${FEATURE_NAMES[feature]}`, has(a.features), has(b.features));
    }
  }
  note('Dias de teste', String(before.trialDays), String(after.trialDays));
  note('Dias de tolerância', String(before.graceDays), String(after.graceDays));
  note('Mensalidades no anual', String(before.annualMonths), String(after.annualMonths));
  return changes;
}

@Injectable()
export class PlansAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async read(): Promise<AdminPlansDto> {
    forgetPlanCatalog();
    const [catalog, counts, log] = await Promise.all([
      loadPlanCatalog(this.prisma),
      this.prisma.subscription.groupBy({
        by: ['plan'],
        where: { status: { not: 'pilot' } },
        _count: { _all: true },
      }),
      this.prisma.adminAccessLog.findMany({
        where: { action: 'plans.changed' },
        orderBy: { occurredAt: 'desc' },
        take: 20,
      }),
    ]);
    const actors = await this.prisma.user.findMany({
      where: { id: { in: log.flatMap((row) => (row.actorUserId ? [row.actorUserId] : [])) } },
      select: { id: true, email: true },
    });
    const count = (plan: string) => counts.find((row) => row.plan === plan)?._count._all ?? 0;
    return {
      catalog: catalogToDto(catalog),
      stores: {
        essential: count('essential'),
        professional: count('professional'),
        team: count('team'),
      },
      history: log.map((row) => ({
        id: String(row.id),
        occurredAt: row.occurredAt.toISOString(),
        actorEmail: actors.find((actor) => actor.id === row.actorUserId)?.email ?? null,
        changes: (row.data as { changes?: string[] } | null)?.changes ?? [],
      })),
    };
  }

  /** Limites e recursos passam a valer para quem já está no plano; o registro vai junto. */
  async save(catalog: PlanCatalogDto, adminUserId: string): Promise<void> {
    forgetPlanCatalog();
    const changes = planChanges(catalogToDto(await loadPlanCatalog(this.prisma)), catalog);
    if (changes.length === 0) return;
    const data = { catalog, updatedAt: new Date(), updatedByUserId: adminUserId };
    await this.prisma.$transaction([
      this.prisma.planSettings.upsert({ where: { id: 1 }, create: data, update: data }),
      this.prisma.adminAccessLog.create({
        data: { actorUserId: adminUserId, action: 'plans.changed', data: { changes } },
      }),
    ]);
    forgetPlanCatalog();
  }
}
