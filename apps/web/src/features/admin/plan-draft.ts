import type { PlanCatalogDto } from '@ordely/contracts';
import { FEATURES, type Feature, PLANS, PLAN_IDS, type PlanId, money } from '@ordely/domain';
import { featureLabels } from '@/features/plans/labels';
import { formatMoney } from '@/lib/format';

/** O que está nos campos: texto, como a pessoa digita. */
export interface Draft {
  plans: Record<PlanId, { price: string; people: string; orders: string; features: Feature[] }>;
  trialDays: string;
  graceDays: string;
  annualMonths: string;
}

const byPlan = <T>(make: (id: PlanId) => T): Record<PlanId, T> => ({
  essential: make('essential'),
  professional: make('professional'),
  team: make('team'),
});

export const toDraft = (catalog: PlanCatalogDto): Draft => ({
  plans: byPlan((id) => {
    const plan = catalog.plans[id];
    return {
      price: (Number(plan.priceMonthlyMinor) / 100).toFixed(2).replace('.', ','),
      people: plan.people?.toString() ?? '',
      orders: plan.ordersPerMonth?.toString() ?? '',
      features: plan.features,
    };
  }),
  trialDays: String(catalog.trialDays),
  graceDays: String(catalog.graceDays),
  annualMonths: String(catalog.annualMonths),
});

// O que não é número vira NaN, e o schema recusa com a mensagem do campo.
const whole = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : Number.NaN);
const optional = (text: string) => (text.trim() === '' ? null : whole(text));

/** "1.234,50" ou "39" em centavos; vazio quando não dá para ler. */
export function minorOf(text: string): string {
  const clean = text
    .trim()
    .replace(/\.(?=\d{3}(\D|$))/g, '')
    .replace(',', '.');
  return /^\d+(\.\d{1,2})?$/.test(clean) ? String(Math.round(Number(clean) * 100)) : '';
}

export const toCatalog = (draft: Draft): PlanCatalogDto => ({
  plans: byPlan((id) => {
    const plan = draft.plans[id];
    return {
      priceMonthlyMinor: minorOf(plan.price),
      people: optional(plan.people),
      ordersPerMonth: optional(plan.orders),
      features: plan.features,
    };
  }),
  trialDays: whole(draft.trialDays),
  graceDays: whole(draft.graceDays),
  annualMonths: whole(draft.annualMonths),
});

/** As mudanças em frases, para conferir antes de salvar. */
export function changesOf(before: PlanCatalogDto, after: PlanCatalogDto): string[] {
  const changes: string[] = [];
  const note = (what: string, from: string, to: string) => {
    if (from !== to) changes.push(`${what}: ${from} → ${to}`);
  };
  const price = (minor: string) => formatMoney(money(BigInt(minor), 'BRL'));
  const limit = (value: number | null) => value?.toLocaleString('pt-BR') ?? 'sem limite';
  for (const id of PLAN_IDS) {
    const [a, b, name] = [before.plans[id], after.plans[id], PLANS[id].name];
    note(`${name}, preço`, price(a.priceMonthlyMinor), price(b.priceMonthlyMinor));
    note(`${name}, pessoas`, limit(a.people), limit(b.people));
    note(`${name}, pedidos por mês`, limit(a.ordersPerMonth), limit(b.ordersPerMonth));
    for (const feature of FEATURES) {
      const has = (list: Feature[]) => (list.includes(feature) ? 'inclui' : 'não inclui');
      note(`${name}, ${featureLabels[feature]}`, has(a.features), has(b.features));
    }
  }
  note('Dias de teste', String(before.trialDays), String(after.trialDays));
  note('Dias de tolerância', String(before.graceDays), String(after.graceDays));
  note('Mensalidades no anual', String(before.annualMonths), String(after.annualMonths));
  return changes;
}
