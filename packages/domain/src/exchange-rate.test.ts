import { describe, expect, it } from 'vitest';
import { averageRate } from './exchange-rate.js';

describe('averageRate', () => {
  it('weighs each exchange by what it bought', () => {
    const exchanges = [
      { paidMinor: 540_000n, receivedMinor: 100_000n },
      { paidMinor: 168_000n, receivedMinor: 30_000n },
    ];
    expect(averageRate(exchanges.slice(0, 1), 'BRL', 'USD')).toBe('5.4');
    expect(averageRate(exchanges, 'BRL', 'USD')).toBe('5.4461538462');
  });

  it('respects a base currency without cents', () => {
    expect(averageRate([{ paidMinor: 730_000n, receivedMinor: 10_000n }], 'PYG', 'USD')).toBe(
      '7300',
    );
  });

  it('has no rate without an exchange', () => {
    expect(averageRate([], 'BRL', 'USD')).toBeNull();
  });
});
