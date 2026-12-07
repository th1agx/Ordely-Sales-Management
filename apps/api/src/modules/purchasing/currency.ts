import {
  SUPPORTED_CURRENCIES,
  averageRate,
  defaultRateSource,
  isCurrencyCode,
  withMarkup,
} from '@ordely/domain';
import type { Transaction } from '../orders/transaction.js';
import { ValidationFailed } from '../../infrastructure/zod.pipe.js';

export async function baseCurrencyOf(tx: Pick<Transaction, 'organization'>): Promise<string> {
  const { baseCurrency } = await tx.organization.findFirstOrThrow({
    select: { baseCurrency: true },
  });
  return baseCurrency;
}

/** Na moeda base a taxa é sempre 1; nas demais, a pessoa informa a do momento da compra. */
export function resolveRate(
  currency: string,
  base: string,
  rate: string | undefined,
  path = 'exchangeRate',
): string {
  if (currency === base) return '1';
  if (rate) return rate;
  throw new ValidationFailed([{ path, message: 'Informe a taxa de câmbio.' }]);
}

/** A taxa média das trocas da lista, que vale para os dólares dela (PRODUCT §6.9). */
export async function listRateOf(
  tx: Pick<Transaction, 'cycleExchange' | 'organization'>,
  cycleId: string | null,
): Promise<string | null> {
  if (!cycleId) return null;
  const exchanges = await tx.cycleExchange.findMany({
    where: { purchaseCycleId: cycleId },
    select: { paidMinor: true, usdMinor: true },
  });
  const base = await baseCurrencyOf(tx);
  if (!isCurrencyCode(base)) return null;
  return averageRate(
    exchanges.map((row) => ({ paidMinor: row.paidMinor, receivedMinor: row.usdMinor })),
    base,
    'USD',
  );
}

export type RateReader = Pick<
  Transaction,
  'purchaseLine' | 'currencyRate' | 'marketQuote' | 'organization'
>;

/**
 * A taxa que a organização escolheu: a digitada ou a cotação do dia com a margem dela. Sem
 * escolha, vale a cotação comercial onde houver. Sem cotação guardada ainda, vale a da compra
 * mais recente na moeda.
 */
export async function suggestedRates(tx: RateReader): Promise<Record<string, string>> {
  const latest = await tx.purchaseLine.findMany({
    distinct: ['currency'],
    orderBy: [{ currency: 'asc' }, { purchasedAt: 'desc' }],
    select: { currency: true, exchangeRate: true },
  });
  const configured = (
    await tx.currencyRate.findMany({
      select: { currency: true, source: true, rateToBase: true, markupPercent: true },
    })
  ).map((row) => ({
    currency: row.currency,
    source: row.source,
    rate: row.rateToBase?.toFixed() ?? null,
    markupPercent: row.markupPercent.toFixed(),
  }));
  const base = await baseCurrencyOf(tx);
  const defaults = isCurrencyCode(base)
    ? SUPPORTED_CURRENCIES.filter(
        (code) => !configured.some((setting) => setting.currency === code),
      ).map((currency) => ({
        currency,
        source: defaultRateSource(currency, base),
        rate: null,
        markupPercent: '0',
      }))
    : [];
  const settings = [...configured, ...defaults];
  const quotes = settings.some((setting) => setting.source !== 'manual')
    ? await tx.marketQuote.findMany({ where: { quoteCurrency: base } })
    : [];
  const chosen = settings.flatMap((setting) => {
    if (setting.source === 'manual') {
      return setting.rate ? [[setting.currency, setting.rate] as const] : [];
    }
    const quote = quotes.find(
      (row) => row.currency === setting.currency && row.kind === setting.source,
    );
    if (!quote) return [];
    return [[setting.currency, withMarkup(quote.rate.toFixed(), setting.markupPercent)] as const];
  });
  return Object.fromEntries([
    ...latest.map((line) => [line.currency, line.exchangeRate.toFixed()] as const),
    ...chosen,
  ]);
}

/** Itens de pedidos confirmados com demanda fora de qualquer lista aberta. */
export const freeDemand = () => ({
  order: { lifecycle: 'confirmed' as const },
  OR: [{ purchaseCycleId: null }, { cycle: { status: 'closed' as const } }],
});
