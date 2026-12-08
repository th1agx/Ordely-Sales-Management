import { describe, expect, it } from 'vitest';
import { canStillDeletePayment, orderTotals } from './order.js';

const items = [
  { quantity: 3, unitPriceMinor: 3_333n },
  { quantity: 1, unitPriceMinor: 1n },
];

describe('orderTotals', () => {
  it('sums the fee of each product and ignores the fee of the whole order', () => {
    const lines = [
      { quantity: 3, unitPriceMinor: 1_000n, unitFeeMinor: 100n },
      { quantity: 1, unitPriceMinor: 500n },
    ];
    expect(orderTotals(lines, null, { type: 'amount', amountMinor: 999n })).toMatchObject({
      feeMinor: 300n,
      totalMinor: 3_800n,
    });
  });

  it('adds the items', () => {
    expect(orderTotals(items)).toEqual({
      subtotalMinor: 10_000n,
      discountMinor: 0n,
      feeMinor: 0n,
      totalMinor: 10_000n,
    });
  });

  it('adds the fee after the discount', () => {
    const items = [{ quantity: 1, unitPriceMinor: 10_000n }];
    const discount = { type: 'amount', amountMinor: 1_000n } as const;
    expect(orderTotals(items, discount, { type: 'amount', amountMinor: 800n })).toMatchObject({
      feeMinor: 800n,
      totalMinor: 9_800n,
    });
    expect(orderTotals(items, discount, { type: 'percent', basisPoints: 3_000 })).toMatchObject({
      feeMinor: 2_700n,
      totalMinor: 11_700n,
    });
  });

  it('rounds a percentage discount half up', () => {
    const one = [{ quantity: 1, unitPriceMinor: 1_005n }];
    expect(orderTotals(one, { type: 'percent', basisPoints: 1_000 })).toMatchObject({
      discountMinor: 101n,
      totalMinor: 904n,
    });
    expect(orderTotals(one, { type: 'percent', basisPoints: 10_000 })?.totalMinor).toBe(0n);
  });

  it('never lets the total go negative', () => {
    expect(orderTotals(items, { type: 'amount', amountMinor: 10_000n })?.totalMinor).toBe(0n);
    expect(orderTotals(items, { type: 'amount', amountMinor: 10_001n })).toBeNull();
    expect(orderTotals(items, { type: 'amount', amountMinor: -1n })).toBeNull();
    expect(orderTotals(items, { type: 'percent', basisPoints: 10_001 })).toBeNull();
  });
});

describe('canStillDeletePayment', () => {
  it('allows ten minutes', () => {
    const at = new Date('2026-11-28T12:00:00Z');
    expect(canStillDeletePayment(at, new Date('2026-11-28T12:10:00Z'))).toBe(true);
    expect(canStillDeletePayment(at, new Date('2026-11-28T12:10:01Z'))).toBe(false);
  });
});
