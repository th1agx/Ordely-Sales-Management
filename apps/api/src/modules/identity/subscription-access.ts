import {
  type Entitlements,
  PLAN_IDS,
  type PlanId,
  SUBSCRIPTION_STATUSES,
  type SubscriptionState,
  type SubscriptionStatus,
  entitlements,
} from '@ordely/domain';
import type { PrismaService } from '../../infrastructure/prisma.service.js';
import { loadPlanCatalog } from './plan-catalog.js';

interface Row {
  plan: string;
  status: string;
  trialEndsAt: Date | null;
  periodEndsAt: Date | null;
  pastDueSince: Date | null;
  ordersLimitExceededAt: Date | null;
}

/**
 * O estado guardado, no formato do domínio. Uma loja sem registro, que não deveria existir, é
 * tratada como piloto: melhor liberar demais do que trancar quem não fez nada.
 */
export function stateOf(row: Row | null): SubscriptionState {
  if (!row) {
    return {
      plan: 'team',
      status: 'pilot',
      trialEndsAt: null,
      periodEndsAt: null,
      pastDueSince: null,
      ordersLimitExceededAt: null,
    };
  }
  return {
    // O banco confere os dois valores com CHECK.
    plan: PLAN_IDS.find((plan) => plan === row.plan) as PlanId,
    status: SUBSCRIPTION_STATUSES.find((status) => status === row.status) as SubscriptionStatus,
    trialEndsAt: row.trialEndsAt,
    periodEndsAt: row.periodEndsAt,
    pastDueSince: row.pastDueSince,
    ordersLimitExceededAt: row.ordersLimitExceededAt,
  };
}

/** O que a loja pode agora. Roda a cada requisição de uma loja, antes de qualquer rota. */
export async function loadAccess(
  prisma: Pick<PrismaService, 'subscription' | 'planSettings'>,
  organizationId: string,
  now = new Date(),
): Promise<Entitlements> {
  const row = await prisma.subscription.findUnique({ where: { organizationId } });
  return entitlements(stateOf(row), now, await loadPlanCatalog(prisma));
}
