import { type CurrencyCode, currencyExponent, isCurrencyCode } from '@ordely/domain';
import type { Cell } from './xlsx';

export const asCurrency = (code: string): CurrencyCode => (isCurrencyCode(code) ? code : 'BRL');

type Value = Exclude<Cell, string | number | null>;

/** Um valor em dinheiro sem símbolo: numa tabela, a moeda está no título da coluna. */
export function money(minor: string | bigint, currency: string): Value {
  const exponent = currencyExponent(asCurrency(currency));
  const text = String(minor);
  if (exponent === 0) return { value: text, style: 'whole' };
  const negative = text.startsWith('-');
  const digits = (negative ? text.slice(1) : text).padStart(exponent + 1, '0');
  return {
    value: `${negative ? '-' : ''}${digits.slice(0, -exponent)}.${digits.slice(-exponent)}`,
    style: 'money',
  };
}

const symbolOf = (currency: string) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: asCurrency(currency) })
    .formatToParts(0)
    .find((part) => part.type === 'currency')!.value;

/** Com o símbolo da moeda, para o resumo, onde não há título de coluna. */
export const cash = (minor: string | bigint, currency: string): Value => ({
  ...money(minor, currency),
  symbol: symbolOf(currency),
});

/** Um resultado: negativo, sai em vermelho. */
export const balance = (minor: string | bigint, currency: string): Value => ({
  ...cash(minor, currency),
  ...(String(minor).startsWith('-') ? { color: 'danger' as const } : {}),
});

export const rate = (value: string): Value => ({ value, style: 'rate' });

/** A parte de um total, de 0 a 1. */
export const share = (part: string | bigint, total: bigint): Value => ({
  value: total === 0n ? '0' : String(Number(part) / Number(total)),
  style: 'percent',
});

/** O Excel conta os dias desde 30/12/1899. */
export const date = (at: Date): Value => ({
  value: String(
    (Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) - Date.UTC(1899, 11, 30)) / 86_400_000,
  ),
  style: 'date',
});

/** Uma data sem hora vale no calendário de quem a digitou, em qualquer fuso. */
export const day = (iso: string): Value => date(new Date(`${iso}T12:00:00`));

export const sum = <Row>(rows: readonly Row[], pick: (row: Row) => string | bigint): bigint =>
  rows.reduce((total, row) => total + BigInt(pick(row)), 0n);
