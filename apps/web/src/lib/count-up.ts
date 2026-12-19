const NUMBER = /\d[\d.]*(?:,\d+)?/;

/** O número dentro de um texto formatado ("R$ 1.234,50"), para poder contar até ele. */
export function readNumber(text: string): { value: number; decimals: number } | null {
  const found = NUMBER.exec(text)?.[0];
  if (!found) return null;
  const [whole = '', cents = ''] = found.split(',');
  return { value: Number(`${whole.replaceAll('.', '')}.${cents || '0'}`), decimals: cents.length };
}

/** O mesmo texto com outro número no lugar, formatado do mesmo jeito. */
export function writeNumber(text: string, value: number, decimals: number): string {
  return text.replace(NUMBER, () =>
    value.toLocaleString('pt-BR', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }),
  );
}

/** Separa os centavos do valor: "R$ 1.234,50" vira "R$ 1.234" e ",50". */
export function splitCents(text: string): [string, string] {
  const cents = /,\d{2}$/.exec(text)?.[0] ?? '';
  return [text.slice(0, text.length - cents.length), cents];
}
