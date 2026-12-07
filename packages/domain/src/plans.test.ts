import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CATALOG,
  GRACE_DAYS,
  PLANS,
  type SubscriptionState,
  entitlements,
  hasFeature,
  monthlyEquivalent,
  ordersLimit,
  planAllows,
  pricePerPeriod,
} from './plans.js';

const NOW = new Date('2026-12-10T12:00:00Z');
const day = (offset: number) => new Date(NOW.getTime() + offset * 24 * 60 * 60 * 1000);
const state = (extra: Partial<SubscriptionState> = {}): SubscriptionState => ({
  plan: 'essential',
  status: 'active',
  trialEndsAt: null,
  periodEndsAt: null,
  pastDueSince: null,
  ordersLimitExceededAt: null,
  ...extra,
});

describe('plans (PRODUCT §6.12)', () => {
  it('has the prices, people and limits of the table', () => {
    expect(
      Object.values(PLANS).map((plan) => [
        plan.id,
        Number(plan.priceMonthlyMinor),
        plan.people,
        plan.ordersPerMonth,
        plan.features,
      ]),
    ).toEqual([
      ['essential', 3900, 1, 150, []],
      ['professional', 8900, 3, 1000, ['finance', 'paymentLink', 'accessProfiles']],
      ['team', 17900, 10, null, ['finance', 'paymentLink', 'accessProfiles', 'siteOrders']],
    ]);
  });

  it('gives the pilot everything, without limits', () => {
    const pilot = entitlements(state({ status: 'pilot' }), NOW);
    expect(pilot).toMatchObject({ mode: 'full', people: null, ordersPerMonth: null });
    expect(hasFeature(pilot, 'siteOrders')).toBe(true);
  });

  it('gives the trial the Professional plan, whatever plan comes next', () => {
    const trial = entitlements(
      state({ status: 'trialing', plan: 'essential', trialEndsAt: day(5) }),
      NOW,
    );
    expect(trial).toMatchObject({ mode: 'full', people: 3, readOnlyFrom: day(5) });
    expect(hasFeature(trial, 'finance')).toBe(true);
    expect(hasFeature(trial, 'siteOrders')).toBe(false);
    expect(entitlements(state({ status: 'trialing', trialEndsAt: day(-1) }), NOW).mode).toBe(
      'read_only',
    );
  });

  it('tolerates a late payment for seven days and then turns read-only', () => {
    const late = (since: Date) =>
      entitlements(state({ plan: 'professional', status: 'past_due', pastDueSince: since }), NOW);
    expect(late(day(-GRACE_DAYS + 1))).toMatchObject({ mode: 'full', readOnlyFrom: day(1) });
    expect(late(day(-GRACE_DAYS)).mode).toBe('read_only');
    expect(late(day(-30)).readOnlyFrom).toBeNull();
  });

  it('keeps a canceled plan until the end of the paid period', () => {
    expect(entitlements(state({ status: 'canceled', periodEndsAt: day(3) }), NOW).mode).toBe(
      'full',
    );
    expect(entitlements(state({ status: 'canceled', periodEndsAt: day(-1) }), NOW).mode).toBe(
      'read_only',
    );
    expect(entitlements(state({ status: 'canceled' }), NOW).mode).toBe('read_only');
  });

  it('holds the finance permissions back on a plan without it', () => {
    const essential = entitlements(state(), NOW);
    expect(planAllows(essential, 'finance.read')).toBe(false);
    expect(planAllows(essential, 'profit.read')).toBe(false);
    expect(planAllows(essential, 'sales.write')).toBe(true);
    expect(planAllows(entitlements(state({ plan: 'professional' }), NOW), 'finance.read')).toBe(
      true,
    );
  });

  it('warns at 80% of the orders, asks for a plan at 100% and stops seven days later', () => {
    expect(ordersLimit(79, 100, null, NOW)).toMatchObject({ level: 'ok', percent: 79 });
    expect(ordersLimit(80, 100, null, NOW)).toMatchObject({ level: 'warning', percent: 80 });
    expect(ordersLimit(100, 100, null, NOW)).toMatchObject({ level: 'over', blockedFrom: day(7) });
    expect(ordersLimit(120, 100, day(-6), NOW).level).toBe('over');
    expect(ordersLimit(120, 100, day(-7), NOW).level).toBe('blocked');
    expect(ordersLimit(5000, null, null, NOW)).toEqual({
      level: 'ok',
      percent: null,
      blockedFrom: null,
    });
  });
});

describe('preço por período', () => {
  it('o anual custa dez mensalidades: dois meses grátis', () => {
    expect(pricePerPeriod(PLANS.professional, 'monthly')).toBe(8_900n);
    expect(pricePerPeriod(PLANS.professional, 'annual')).toBe(89_000n);
  });

  it('o anual por mês descarta a fração de centavo', () => {
    // R$ 290,00 / 12 = R$ 24,1666…
    expect(monthlyEquivalent(PLANS.professional, 'annual')).toBe(7_416n);
    expect(monthlyEquivalent(PLANS.essential, 'monthly')).toBe(3_900n);
  });
});

describe('catálogo ajustado no console', () => {
  const catalog = {
    ...DEFAULT_CATALOG,
    graceDays: 2,
    plans: {
      ...DEFAULT_CATALOG.plans,
      essential: { ...DEFAULT_CATALOG.plans.essential, people: 4, features: ['finance' as const] },
      team: { ...DEFAULT_CATALOG.plans.team, features: [] },
    },
  };
  const base = {
    plan: 'essential' as const,
    status: 'active' as const,
    trialEndsAt: null,
    periodEndsAt: null,
    pastDueSince: null,
    ordersLimitExceededAt: null,
  };
  const now = new Date('2026-12-07T12:00:00Z');

  it('vale o que o catálogo diz', () => {
    expect(entitlements(base, now, catalog)).toMatchObject({
      people: 4,
      features: ['finance'],
      graceDays: 2,
    });
    const late = {
      ...base,
      status: 'past_due' as const,
      pastDueSince: new Date('2026-12-05T12:00:00Z'),
    };
    expect(entitlements(late, now, catalog).mode).toBe('read_only');
  });

  it('o gratuito continua com tudo', () => {
    const free = entitlements({ ...base, status: 'pilot' }, now, catalog);
    expect(free.features).toEqual(['finance', 'paymentLink', 'accessProfiles', 'siteOrders']);
    expect(free.people).toBeNull();
  });
});
