import { describe, expect, it } from 'vitest';
import {
  IDENTITY_RATE,
  add,
  compare,
  convert,
  convertBack,
  money,
  multiplyByQuantity,
  parseExchangeRate,
  percentageOf,
  subtract,
  sum,
} from './index.js';

const brl = (minor: bigint) => money(minor, 'BRL');

describe('Money arithmetic', () => {
  it('adds and subtracts without floating point drift', () => {
    expect(add(brl(10n), brl(20n)).amountMinor).toBe(30n);
    expect(subtract(brl(10n), brl(25n)).amountMinor).toBe(-15n);
    const tenths = Array.from({ length: 10 }, () => brl(10n));
    expect(sum(tenths, 'BRL').amountMinor).toBe(100n);
  });

  it('rejects operations across currencies', () => {
    expect(() => add(brl(1n), money(1n, 'USD'))).toThrow(TypeError);
    expect(() => compare(brl(1n), money(1n, 'PYG'))).toThrow(TypeError);
  });

  it('multiplies by integer quantity only', () => {
    expect(multiplyByQuantity(brl(1999n), 3).amountMinor).toBe(5997n);
    expect(() => multiplyByQuantity(brl(1n), 1.5)).toThrow(RangeError);
  });
});

describe('percentageOf', () => {
  it('rounds half away from zero', () => {
    expect(percentageOf(brl(1005n), 1000).amountMinor).toBe(101n); // 100,5 → 101
    expect(percentageOf(brl(1004n), 1000).amountMinor).toBe(100n);
    expect(percentageOf(brl(-1005n), 1000).amountMinor).toBe(-101n);
  });
});

describe('convert', () => {
  it('converts between currencies with the same exponent', () => {
    // US$ 100,00 a 5,1234 → R$ 512,34
    expect(convert(money(10_000n, 'USD'), 'BRL', parseExchangeRate('5.1234')).amountMinor).toBe(
      51_234n,
    );
  });

  it('converts from a zero-exponent currency (PYG → BRL)', () => {
    // ₲ 1.000.000 a 0,00075 → R$ 750,00
    expect(convert(money(1_000_000n, 'PYG'), 'BRL', parseExchangeRate('0.00075')).amountMinor).toBe(
      75_000n,
    );
  });

  it('converts to a zero-exponent currency (BRL → PYG)', () => {
    // R$ 100,00 a 1.350 → ₲ 135.000
    expect(convert(brl(10_000n), 'PYG', parseExchangeRate('1350')).amountMinor).toBe(135_000n);
  });

  it('rounds once at the end', () => {
    // 3 centavos a 0,5 = 1,5 → 2
    expect(convert(money(3n, 'USD'), 'BRL', parseExchangeRate('0.5')).amountMinor).toBe(2n);
    expect(convert(money(-3n, 'USD'), 'BRL', parseExchangeRate('0.5')).amountMinor).toBe(-2n);
  });

  it('keeps value under the identity rate', () => {
    expect(convert(brl(777n), 'BRL', IDENTITY_RATE).amountMinor).toBe(777n);
  });
});

describe('convertBack', () => {
  it('divides by the rate and rounds once', () => {
    const rate = parseExchangeRate('5.4321');
    expect(convertBack(brl(1000n), 'USD', rate)).toEqual(money(184n, 'USD'));
    expect(convertBack(brl(-1000n), 'USD', rate).amountMinor).toBe(-184n);
  });

  it('respects the decimal places of each currency', () => {
    expect(convertBack(money(7500n, 'PYG'), 'USD', parseExchangeRate('7500')).amountMinor).toBe(
      100n,
    );
  });
});

describe('parseExchangeRate', () => {
  it('accepts up to ten decimal places', () => {
    expect(parseExchangeRate('1.0000000001')).toEqual({ units: 10_000_000_001n, scale: 10 });
  });

  it.each(['', '-1', '1,5', '1.', '.5', '0', '0.0', '1.00000000001', 'abc'])(
    'rejects %j',
    (text) => {
      expect(() => parseExchangeRate(text)).toThrow(RangeError);
    },
  );
});
