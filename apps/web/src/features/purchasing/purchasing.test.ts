import type { CycleDto, CycleRowDto, DemandDto } from '@ordely/contracts';
import { describe, expect, it } from 'vitest';
import type { Cell } from '@/lib/xlsx';
import { LIST_FILTERS, matchesSearch, parseRateInput, previewPurchase } from './list-logic';
import { type PurchaseValues, purchaseInput, totalDifference, unitCostOf } from './purchase-fields';
import { cycleList } from './report';

const demand = (customerName: string, orderNumber: number, pending: number): DemandDto => ({
  itemId: customerName,
  orderId: customerName,
  orderNumber,
  customerName,
  confirmedAt: `2026-11-2${orderNumber}T12:00:00.000Z`,
  quantity: pending,
  pending,
  allocated: 0,
  delivered: 0,
  inCycle: true,
});

const row: CycleRowDto = {
  productId: 'p',
  name: '=Fone "bom"',
  sku: 'P01',
  categoryName: 'Áudio',
  photoVersion: null,
  needed: 6,
  missing: 6,
  bought: 0,
  state: 'not_bought',
  unavailable: false,
  notes: null,
  estimatedUnitCost: { amountMinor: '1005', currency: 'USD' },
  estimateFromList: false,
  remainingEstimateMinor: null,
  spentMinor: '0',
  demands: [demand('João Silva', 1, 2), demand('Maria', 2, 1), demand('Pedro', 3, 3)],
  purchases: [],
};

describe('purchase list', () => {
  it('previews who receives the units', () => {
    const preview = previewPurchase(row.demands, 5);
    expect(preview.lines.map((line) => [line.receives, line.stillPending])).toEqual([
      [2, 0],
      [1, 0],
      [2, 1],
    ]);
    expect(preview.surplus).toBe(0);
    expect(previewPurchase(row.demands, 9).surplus).toBe(3);
  });

  it('searches by product, SKU or customer, without accents', () => {
    expect(matchesSearch(row, 'joao')).toBe(true);
    expect(matchesSearch(row, 'p01')).toBe(true);
    expect(matchesSearch(row, 'relogio')).toBe(false);
    expect(LIST_FILTERS.missing.match({ ...row, unavailable: true })).toBe(false);
  });

  it('reads an exchange rate typed with a comma', () => {
    expect(parseRateInput(' 5,4321 ')).toBe('5.4321');
    expect(parseRateInput('0')).toBeNull();
    expect(parseRateInput('1.000,50')).toBeNull();
  });

  it('exports what to buy, who waits and the totals', () => {
    const cycle = {
      number: 1,
      name: 'Viagem',
      startsOn: '2026-12-12',
      status: 'open',
      rows: [row],
    };
    const [sheet] = cycleList(cycle as unknown as CycleDto, 'BRL');
    const [line, total] = sheet!.rows.map((cells) =>
      ('strong' in cells ? cells.strong : (cells as readonly Cell[])).map((cell) =>
        cell !== null && typeof cell === 'object' ? cell.value : cell,
      ),
    );
    expect(line).toEqual([
      'Áudio',
      '=Fone "bom"',
      'P01',
      6,
      0,
      6,
      'Não comprado',
      '10.05',
      'USD',
      null,
      '0.00',
      'João 2, Maria 1, Pedro 3',
    ]);
    expect(total!.slice(0, 6)).toEqual(['Total', null, null, 6, 0, 6]);
  });
});

describe('purchase cost by total', () => {
  const values = (patch: Partial<PurchaseValues>): PurchaseValues => ({
    quantity: 3,
    unitCostMinor: 0n,
    currency: 'BRL',
    rate: '',
    costEntry: 'total',
    totalMinor: 27000n,
    ...patch,
  });

  it('divides the total by the quantity', () => {
    expect(unitCostOf(values({}))).toBe(9000n);
    expect(totalDifference(values({}))).toBe(0n);
  });

  it('rounds half up and shows how far the recorded total is from the typed one', () => {
    // R$ 100,00 em 3 unidades: 33,33 cada, o total gravado fica R$ 0,01 a menos.
    const typed = values({ totalMinor: 10000n });
    expect(unitCostOf(typed)).toBe(3333n);
    expect(totalDifference(typed)).toBe(-1n);
    // R$ 0,05 em 2 unidades: 2,5 centavos sobe para 3, e o total gravado passa 1 centavo.
    const half = values({ quantity: 2, totalMinor: 5n });
    expect(unitCostOf(half)).toBe(3n);
    expect(totalDifference(half)).toBe(1n);
  });

  it('keeps the cost of each unit when that is how it was typed', () => {
    const unit = values({ costEntry: 'unit', unitCostMinor: 1234n, totalMinor: 1n });
    expect(unitCostOf(unit)).toBe(1234n);
    expect(totalDifference(unit)).toBe(0n);
    expect(unitCostOf({ ...unit, costEntry: undefined })).toBe(1234n);
  });

  it('sends the computed cost of each unit to the API', () => {
    const result = purchaseInput('p', values({ totalMinor: 10000n }), 'BRL');
    expect(result).toMatchObject({
      input: { quantity: 3, unitCost: { amountMinor: '3333', currency: 'BRL' } },
    });
  });

  it('asks for the total, and refuses a total too small to divide', () => {
    expect(purchaseInput('p', values({ totalMinor: 0n }), 'BRL')).toEqual({
      problem: 'Informe o total pago.',
    });
    expect(purchaseInput('p', values({ quantity: 3, totalMinor: 1n }), 'BRL')).toEqual({
      problem: 'O total é pequeno demais para dividir entre as unidades.',
    });
  });
});
