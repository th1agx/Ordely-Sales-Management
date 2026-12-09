import type { Permission } from './access.js';

/**
 * Planos e assinatura (PRODUCT §6.12). Regras puras: o servidor as aplica a cada requisição e a
 * interface usa as mesmas para não oferecer o que será recusado.
 */
export const PLAN_IDS = ['essential', 'professional', 'team'] as const;
export type PlanId = (typeof PLAN_IDS)[number];

/** O que um plano libera, além do que todos têm (pedidos, compras, entregas, clientes, estoque). */
export const FEATURES = ['finance', 'paymentLink', 'accessProfiles', 'siteOrders'] as const;
export type Feature = (typeof FEATURES)[number];

export interface PlanSpec {
  readonly id: PlanId;
  readonly name: string;
  /** Em centavos de real, por mês. */
  readonly priceMonthlyMinor: bigint;
  /** `null` é sem limite. */
  readonly people: number | null;
  readonly ordersPerMonth: number | null;
  readonly features: readonly Feature[];
}

export const PLANS: Readonly<Record<PlanId, PlanSpec>> = {
  essential: {
    id: 'essential',
    name: 'Essencial',
    priceMonthlyMinor: 3_900n,
    people: 1,
    ordersPerMonth: 150,
    features: [],
  },
  professional: {
    id: 'professional',
    name: 'Profissional',
    priceMonthlyMinor: 8_900n,
    people: 3,
    ordersPerMonth: 1_000,
    features: ['finance', 'paymentLink', 'accessProfiles'],
  },
  team: {
    id: 'team',
    name: 'Equipe',
    priceMonthlyMinor: 17_900n,
    people: 10,
    ordersPerMonth: null,
    features: ['finance', 'paymentLink', 'accessProfiles', 'siteOrders'],
  },
};

/** Mensal ou anual; o anual sai por dez mensalidades, com dois meses grátis (PRODUCT §6.12). */
export const BILLING_PERIODS = ['monthly', 'annual'] as const;
export type BillingPeriod = (typeof BILLING_PERIODS)[number];
export const ANNUAL_MONTHS_CHARGED = 10n;

/** Quanto se paga por período, em centavos de real. */
export const pricePerPeriod = (
  plan: PlanSpec,
  period: BillingPeriod,
  annualMonths: number = Number(ANNUAL_MONTHS_CHARGED),
): bigint =>
  period === 'annual' ? plan.priceMonthlyMinor * BigInt(annualMonths) : plan.priceMonthlyMinor;

/** O anual dividido por doze, sem a fração de centavo: o que ele custa por mês. */
export const monthlyEquivalent = (
  plan: PlanSpec,
  period: BillingPeriod,
  annualMonths?: number,
): bigint =>
  period === 'annual' ? pricePerPeriod(plan, 'annual', annualMonths) / 12n : plan.priceMonthlyMinor;

/**
 * `pilot`: quem participa do piloto não paga e tem tudo liberado, sem limites. É também o que
 * toda loja é enquanto a cobrança não existe.
 */
export const SUBSCRIPTION_STATUSES = [
  'pilot',
  'trialing',
  'active',
  'past_due',
  'canceled',
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** O que está guardado da assinatura de uma loja. */
export interface SubscriptionState {
  readonly plan: PlanId;
  readonly status: SubscriptionStatus;
  /** Fim do teste de 14 dias, enquanto `trialing`. */
  readonly trialEndsAt: Date | null;
  /** Fim do período pago; vale até lá mesmo depois de cancelar. */
  readonly periodEndsAt: Date | null;
  /** Desde quando o pagamento está atrasado. */
  readonly pastDueSince: Date | null;
  /** Quando a loja passou do limite de pedidos do mês. */
  readonly ordersLimitExceededAt: Date | null;
}

export const GRACE_DAYS = 7;
export const TRIAL_DAYS = 14;
/** Quantos dias antes do fim do teste o e-mail avisa da primeira cobrança. */
export const TRIAL_NOTICE_DAYS = 3;
/** A partir de quanto do limite de pedidos o sistema avisa. */
export const ORDERS_WARNING_SHARE = 0.8;

/**
 * O que a Ordely vende: os planos e os prazos. Os valores abaixo são o ponto de partida; quem
 * cuida da plataforma os ajusta no console, e é o catálogo guardado que vale (PRODUCT §6.12).
 */
export interface PlanCatalog {
  readonly plans: Readonly<Record<PlanId, PlanSpec>>;
  readonly trialDays: number;
  readonly graceDays: number;
  /** Quantas mensalidades o plano anual cobra. */
  readonly annualMonths: number;
}

export const DEFAULT_CATALOG: PlanCatalog = {
  plans: PLANS,
  trialDays: TRIAL_DAYS,
  graceDays: GRACE_DAYS,
  annualMonths: Number(ANNUAL_MONTHS_CHARGED),
};

const DAY_MS = 24 * 60 * 60 * 1000;
const after = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);

/** O que a loja pode, hoje, dado o estado da assinatura. */
export interface Entitlements {
  /** `read_only`: só leitura e exportação; nada é apagado. */
  readonly mode: 'full' | 'read_only';
  readonly plan: PlanSpec;
  readonly features: readonly Feature[];
  readonly people: number | null;
  readonly ordersPerMonth: number | null;
  /** Quando a loja passa a somente leitura, se isso ainda vai acontecer. */
  readonly readOnlyFrom: Date | null;
  /** Dias de tolerância depois do atraso ou do limite de pedidos. */
  readonly graceDays: number;
}

export function entitlements(
  state: SubscriptionState,
  now: Date,
  catalog: PlanCatalog = DEFAULT_CATALOG,
): Entitlements {
  const pilot = state.status === 'pilot';
  const trial = state.status === 'trialing';
  // O teste é do Profissional, seja qual for o plano que a pessoa vai escolher.
  // O piloto tem todos os recursos e nenhum limite, qualquer que seja o catálogo.
  const plan: PlanSpec = pilot
    ? { ...catalog.plans.team, people: null, ordersPerMonth: null, features: FEATURES }
    : trial
      ? catalog.plans.professional
      : catalog.plans[state.plan];

  let readOnlyFrom: Date | null = null;
  if (trial) readOnlyFrom = state.trialEndsAt;
  else if (state.status === 'past_due' && state.pastDueSince) {
    readOnlyFrom = after(state.pastDueSince, catalog.graceDays);
  } else if (state.status === 'canceled') readOnlyFrom = state.periodEndsAt ?? new Date(0);
  const mode = readOnlyFrom && readOnlyFrom.getTime() <= now.getTime() ? 'read_only' : 'full';

  return {
    mode,
    plan,
    features: plan.features,
    people: plan.people,
    ordersPerMonth: plan.ordersPerMonth,
    readOnlyFrom: mode === 'full' ? readOnlyFrom : null,
    graceDays: catalog.graceDays,
  };
}

export const hasFeature = (access: Pick<Entitlements, 'features'>, feature: Feature): boolean =>
  access.features.includes(feature);

/** Permissões que dependem de um recurso do plano. As demais valem em qualquer plano. */
const NEEDS_FEATURE: Partial<Record<Permission, Feature>> = {
  'finance.read': 'finance',
  'profit.read': 'finance',
};

/** O plano libera o que a permissão pede? Quem só tem a permissão pelo perfil ainda não pode. */
export const planAllows = (
  access: Pick<Entitlements, 'features'>,
  permission: Permission,
): boolean => {
  const needed = NEEDS_FEATURE[permission];
  return needed === undefined || hasFeature(access, needed);
};

export type OrdersLimitLevel = 'ok' | 'warning' | 'over' | 'blocked';

export interface OrdersLimit {
  readonly level: OrdersLimitLevel;
  /** Quanto do limite já foi usado; `null` sem limite. */
  readonly percent: number | null;
  /** Quando a loja deixa de criar pedidos, se já passou do limite. */
  readonly blockedFrom: Date | null;
}

/**
 * Pedidos do mês contra o limite: aviso em 80%; ao chegar a 100%, pede a troca de plano; sete
 * dias depois, deixa de criar pedidos novos (PRODUCT §6.12).
 */
export function ordersLimit(
  used: number,
  limit: number | null,
  exceededAt: Date | null,
  now: Date,
  graceDays: number = GRACE_DAYS,
): OrdersLimit {
  if (limit === null) return { level: 'ok', percent: null, blockedFrom: null };
  const percent = Math.floor((used / limit) * 100);
  if (used < limit) {
    return {
      level: used >= limit * ORDERS_WARNING_SHARE ? 'warning' : 'ok',
      percent,
      blockedFrom: null,
    };
  }
  const since = exceededAt ?? now;
  const blockedFrom = after(since, graceDays);
  return {
    level: blockedFrom.getTime() <= now.getTime() ? 'blocked' : 'over',
    percent,
    blockedFrom,
  };
}
