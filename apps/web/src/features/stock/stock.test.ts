import type { LeftoverDto, ToDeliverDto } from '@ordely/contracts';
import { describe, expect, it } from 'vitest';
import { STOCK_FILTERS, sortStock, stockRows } from './stock-logic';

const surplus = (name: string, available: number, pending = 0): LeftoverDto => ({
  productId: name,
  name,
  sku: name,
  available,
  pending,
  costMinor: '0',
  lines: [],
});
const delivery = (name: string, quantity: number): ToDeliverDto => ({
  productId: name,
  name,
  sku: name,
  quantity,
  orders: [],
});

describe('stock', () => {
  const rows = stockRows({
    items: [surplus('Capa', 2), surplus('Zoom', 1, 3)],
    toDeliver: [delivery('Capa', 3), delivery('Fone', 1)],
    suggestedRates: {},
  });

  it('sorts by name, by units on hand and keeps the waiting order by default', () => {
    expect(sortStock(rows, 'waiting')).toBe(rows);
    expect(sortStock(rows, 'name').map((row) => row.name)).toEqual(['Capa', 'Fone', 'Zoom']);
    expect(sortStock(rows, 'onHand')[0]?.name).toBe('Capa');
  });

  it('adds up what is on hand per product, urgent leftovers first', () => {
    expect(rows.map((row) => [row.name, row.onHand])).toEqual([
      ['Zoom', 1],
      ['Capa', 5],
      ['Fone', 1],
    ]);
  });

  it('filters by leftovers and by what waits for delivery', () => {
    const names = (filter: keyof typeof STOCK_FILTERS) =>
      rows.filter(STOCK_FILTERS[filter]).map((row) => row.name);
    expect(names('surplus')).toEqual(['Zoom', 'Capa']);
    expect(names('delivery')).toEqual(['Capa', 'Fone']);
  });
});
