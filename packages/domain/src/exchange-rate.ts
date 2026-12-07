import { type CurrencyCode, currencyExponent } from './currency.js';
import { divideRoundHalfAwayFromZero } from './rounding.js';

const RATE_PATTERN = /^\d+(\.\d{1,10})?$/;

/** Taxa decimal exata: valor = units / 10^scale. Nunca usa ponto flutuante. */
export interface ExchangeRate {
  readonly units: bigint;
  readonly scale: number;
}

export function parseExchangeRate(text: string): ExchangeRate {
  if (!RATE_PATTERN.test(text)) throw new RangeError(`Invalid exchange rate: "${text}"`);
  const [whole = '0', fraction = ''] = text.split('.');
  const units = BigInt(whole + fraction);
  if (units === 0n) throw new RangeError('Exchange rate must be positive');
  return { units, scale: fraction.length };
}

export const IDENTITY_RATE: ExchangeRate = { units: 1n, scale: 0 };

/**
 * Taxa média de uma ou mais trocas: unidades pagas na moeda base por 1 unidade da moeda
 * recebida, com as 10 casas que o banco guarda e sem zeros à direita.
 */
export function averageRate(
  exchanges: readonly { paidMinor: bigint; receivedMinor: bigint }[],
  base: CurrencyCode,
  received: CurrencyCode,
): string | null {
  const paid = exchanges.reduce((sum, exchange) => sum + exchange.paidMinor, 0n);
  const bought = exchanges.reduce((sum, exchange) => sum + exchange.receivedMinor, 0n);
  if (paid <= 0n || bought <= 0n) return null;
  const units = divideRoundHalfAwayFromZero(
    paid * 10n ** BigInt(currencyExponent(received) + 10),
    bought * 10n ** BigInt(currencyExponent(base)),
  );
  const digits = String(units).padStart(11, '0');
  return `${digits.slice(0, -10)}.${digits.slice(-10)}`.replace(/\.?0+$/, '');
}
