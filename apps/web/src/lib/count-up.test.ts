import { describe, expect, it } from 'vitest';
import { readNumber, splitCents, writeNumber } from './count-up';

describe('número que conta', () => {
  it('lê o valor e as casas de um texto formatado', () => {
    expect(readNumber('R$ 3.575,20')).toEqual({ value: 3575.2, decimals: 2 });
    expect(readNumber('6')).toEqual({ value: 6, decimals: 0 });
    expect(readNumber('–')).toBeNull();
  });

  it('troca só o número e mantém o resto do texto', () => {
    expect(writeNumber('≈ -R$ 3.575,20', 1200.5, 2)).toBe('≈ -R$ 1.200,50');
    expect(writeNumber('3 pessoas', 1, 0)).toBe('1 pessoas');
  });

  it('no fim da contagem, o texto é o original', () => {
    for (const text of ['R$ 1.234.567,89', 'R$ 0,00', '12']) {
      const { value, decimals } = readNumber(text)!;
      expect(writeNumber(text, value, decimals)).toBe(text);
    }
  });

  it('separa os centavos só de valores em dinheiro', () => {
    expect(splitCents('R$ 1.234,50')).toEqual(['R$ 1.234', ',50']);
    expect(splitCents('R$ 5,6787')).toEqual(['R$ 5,6787', '']);
    expect(splitCents('12')).toEqual(['12', '']);
  });
});
