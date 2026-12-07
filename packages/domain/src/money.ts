import { type CurrencyCode, currencyExponent } from './currency.js';
import type { ExchangeRate } from './exchange-rate.js';
import { divideRoundHalfAwayFromZero } from './rounding.js';

/** Valor monetário na menor unidade da moeda (centavos de BRL, guaranis inteiros). */
export interface Money {
  readonly amountMinor: bigint;
  readonly currency: CurrencyCode;
}

export function money(amountMinor: bigint, currency: CurrencyCode): Money {
  return { amountMinor, currency };
}

export function zero(currency: CurrencyCode): Money {
  return money(0n, currency);
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new TypeError(`Currency mismatch: ${a.currency} and ${b.currency}`);
  }
}

export function add(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amountMinor + b.amountMinor, a.currency);
}

export function subtract(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amountMinor - b.amountMinor, a.currency);
}

export function sum(values: readonly Money[], currency: CurrencyCode): Money {
  return values.reduce((total, value) => add(total, value), zero(currency));
}

export function multiplyByQuantity(value: Money, quantity: number): Money {
  if (!Number.isSafeInteger(quantity)) throw new RangeError('Quantity must be an integer');
  return money(value.amountMinor * BigInt(quantity), value.currency);
}

/** Percentual com até duas casas decimais, em pontos-base (10,5% = 1050). */
export function percentageOf(value: Money, basisPoints: number): Money {
  if (!Number.isSafeInteger(basisPoints)) throw new RangeError('Basis points must be an integer');
  return money(
    divideRoundHalfAwayFromZero(value.amountMinor * BigInt(basisPoints), 10_000n),
    value.currency,
  );
}

export function isNegative(value: Money): boolean {
  return value.amountMinor < 0n;
}

export function isZero(value: Money): boolean {
  return value.amountMinor === 0n;
}

export function compare(a: Money, b: Money): -1 | 0 | 1 {
  assertSameCurrency(a, b);
  if (a.amountMinor === b.amountMinor) return 0;
  return a.amountMinor < b.amountMinor ? -1 : 1;
}

/**
 * Converte para outra moeda com a taxa informada (unidades da moeda de destino
 * por 1 unidade da moeda de origem), arredondando uma única vez no final.
 */
export function convert(value: Money, target: CurrencyCode, rate: ExchangeRate): Money {
  const exponentDifference = currencyExponent(target) - currencyExponent(value.currency);
  const numeratorScale = exponentDifference > 0 ? 10n ** BigInt(exponentDifference) : 1n;
  const denominatorScale = exponentDifference < 0 ? 10n ** BigInt(-exponentDifference) : 1n;
  const numerator = value.amountMinor * rate.units * numeratorScale;
  const denominator = 10n ** BigInt(rate.scale) * denominatorScale;
  return money(divideRoundHalfAwayFromZero(numerator, denominator), target);
}

/**
 * O caminho de volta de `convert`: a taxa diz quantas unidades da moeda de origem valem 1 unidade
 * da moeda de destino (reais por dólar), arredondando uma única vez no final.
 */
export function convertBack(value: Money, target: CurrencyCode, rate: ExchangeRate): Money {
  const numerator = value.amountMinor * 10n ** BigInt(rate.scale + currencyExponent(target));
  const denominator = rate.units * 10n ** BigInt(currencyExponent(value.currency));
  return money(divideRoundHalfAwayFromZero(numerator, denominator), target);
}
