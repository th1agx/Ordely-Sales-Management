import { currencyExponent, isCurrencyCode } from '@ordely/domain';
import { downloadFile } from './download';

/** Número no padrão das planilhas em português, sem separador de milhar. */
export function csvAmount(minor: string, currency: string): string {
  const exponent = isCurrencyCode(currency) ? currencyExponent(currency) : 2;
  if (exponent === 0) return minor;
  const negative = minor.startsWith('-');
  const digits = (negative ? minor.slice(1) : minor).padStart(exponent + 1, '0');
  return `${negative ? '-' : ''}${digits.slice(0, -exponent)},${digits.slice(-exponent)}`;
}

/** Uma planilha não pode ler como fórmula um nome que alguém digitou. */
function cell(value: string | number): string {
  const text = String(value);
  // Um número negativo é número, não fórmula.
  const formula = /^[=+\-@\t\r]/.test(text) && !/^-\d+(,\d+)?$/.test(text);
  const safe = formula ? `'${text}` : text;
  return /[";\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** O marcador no início faz o Excel reconhecer os acentos. */
export const toCsv = (rows: readonly (readonly (string | number)[])[]): string =>
  `﻿${rows.map((row) => row.map(cell).join(';')).join('\r\n')}`;

export function downloadCsv(name: string, content: string): void {
  downloadFile(name, 'csv', new Blob([content], { type: 'text/csv;charset=utf-8' }));
}
