import { type SubscriptionDto, catalogFromDto } from '@ordely/contracts';
import { type BillingPeriod, type PlanId, money, pricePerPeriod } from '@ordely/domain';
import { formatMoney, formatShortDate } from '@/lib/format';

const DAY_MS = 86_400_000;

type Subscription = Pick<
  SubscriptionDto,
  | 'plan'
  | 'planName'
  | 'status'
  | 'priceMonthlyMinor'
  | 'trialEndsAt'
  | 'periodEndsAt'
  | 'readOnlyFrom'
>;

export type Tone = 'ok' | 'warning' | 'danger' | 'neutral';

export interface Standing {
  /** A situação em poucas palavras, ao lado do nome do plano. */
  label: string;
  tone: Tone;
  /** O que acontece em seguida, com data e valor. */
  detail: string;
}

/** Reais sem centavos quando são redondos: "R$ 59", "R$ 24,16". */
export const reais = (minor: bigint | string) =>
  formatMoney(money(BigInt(minor), 'BRL')).replace(/,00$/, '');

const daysUntil = (iso: string, now: Date) =>
  Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / DAY_MS));

const on = (iso: string) => formatShortDate(new Date(iso));

const remaining = (days: number) =>
  days === 0 ? 'Acaba hoje.' : days === 1 ? 'Falta 1 dia.' : `Faltam ${days} dias.`;

/** A frase do alto da tela de plano, uma por situação da assinatura. */
export function standing(sub: Subscription, now: Date): Standing {
  const price = sub.priceMonthlyMinor ? reais(sub.priceMonthlyMinor) : null;
  switch (sub.status) {
    case 'pilot':
      return {
        label: 'Sem cobrança',
        tone: 'neutral',
        detail:
          'A loja usa a Ordely de graça, com tudo liberado e sem limites, enquanto a cobrança não começa. Nenhum cartão foi cadastrado.',
      };
    case 'trialing': {
      if (!sub.trialEndsAt)
        return { label: 'Em teste', tone: 'ok', detail: 'Teste grátis em andamento.' };
      const first = price
        ? ` A primeira cobrança, de ${price}, sai em ${on(sub.trialEndsAt)}, com aviso por e-mail antes.`
        : '';
      return {
        label: 'Em teste',
        tone: 'ok',
        detail: `Teste grátis até ${on(sub.trialEndsAt)}. ${remaining(daysUntil(sub.trialEndsAt, now))}${first} Cancele antes e nada é cobrado.`,
      };
    }
    case 'active':
      return {
        label: 'Em dia',
        tone: 'ok',
        detail:
          sub.periodEndsAt && price
            ? `Próxima cobrança em ${on(sub.periodEndsAt)}: ${price}, no cartão cadastrado no Mercado Pago.`
            : 'Assinatura em dia.',
      };
    case 'past_due':
      return {
        label: 'Pagamento atrasado',
        tone: 'danger',
        detail: `A última cobrança não passou. Atualize o cartão no Mercado Pago${
          sub.readOnlyFrom
            ? `: a partir de ${on(sub.readOnlyFrom)}, a loja fica só para consulta`
            : ''
        }. Nada é apagado.`,
      };
    case 'canceled': {
      const until = sub.periodEndsAt ?? sub.trialEndsAt;
      const open = until && new Date(until) > now;
      return {
        label: 'Cancelada',
        tone: 'warning',
        detail: open
          ? `Acesso completo até ${on(until)}. Depois, a loja fica só para consulta: nada é apagado e os dados podem ser exportados. Assine de novo quando quiser.`
          : 'A loja está só para consulta: nada foi apagado e os dados podem ser exportados. Assine de novo para voltar a registrar.',
      };
    }
  }
}

/** O que o botão de cada plano faz para esta assinatura. */
export type PlanAction = 'current' | 'subscribe' | 'change';

export function planAction(sub: Pick<Subscription, 'plan' | 'status'>, plan: PlanId): PlanAction {
  if (sub.status === 'pilot' || sub.status === 'canceled') return 'subscribe';
  return sub.plan === plan ? 'current' : 'change';
}

/** Quanto e quando a primeira cobrança sai, mostrado antes de ir ao Mercado Pago (PRODUCT §6.12). */
export function firstCharge(
  sub: Pick<SubscriptionDto, 'status' | 'trialEndsAt' | 'periodEndsAt' | 'catalog'>,
  plan: PlanId,
  period: BillingPeriod,
  now: Date,
): { amountMinor: bigint; date: Date; trial: boolean } {
  const catalog = catalogFromDto(sub.catalog);
  const amountMinor = pricePerPeriod(catalog.plans[plan], period, catalog.annualMonths);
  switch (sub.status) {
    // Quem começa agora ganha os dias de teste; a cobrança vem no fim deles.
    case 'pilot':
      return {
        amountMinor,
        date: new Date(now.getTime() + catalog.trialDays * DAY_MS),
        trial: true,
      };
    case 'trialing':
      return {
        amountMinor,
        date: sub.trialEndsAt ? new Date(sub.trialEndsAt) : now,
        trial: true,
      };
    // A troca vale na próxima cobrança; quem estava cancelado paga ao assinar.
    case 'active':
    case 'past_due':
      return {
        amountMinor,
        date: sub.periodEndsAt ? new Date(sub.periodEndsAt) : now,
        trial: false,
      };
    case 'canceled':
      return { amountMinor, date: now, trial: false };
  }
}
