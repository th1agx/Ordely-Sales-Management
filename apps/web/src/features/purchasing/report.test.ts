import type { CycleDto, CycleResultDto } from '@ordely/contracts';
import { describe, expect, it } from 'vitest';
import { toXlsx } from '@/lib/xlsx';
import { cycleReport } from './report';

const cycle: CycleDto = {
  id: 'c',
  number: 3,
  name: 'Viagem',
  startsOn: '2026-12-12',
  status: 'closed',
  products: 1,
  neededUnits: 3,
  missingUnits: 0,
  spentMinor: '8000',
  remainingEstimateMinor: '0',
  productsWithoutEstimate: 0,
  suggestedRates: {},
  ordersOutside: 0,
  listRate: null,
  rows: [
    {
      productId: 'p',
      name: '=Fone <novo> & bom',
      sku: 'P01',
      categoryName: null,
      photoVersion: null,
      needed: 3,
      missing: 0,
      bought: 5,
      state: 'bought',
      unavailable: false,
      notes: null,
      estimatedUnitCost: null,
      estimateFromList: false,
      remainingEstimateMinor: '0',
      spentMinor: '8000',
      demands: [],
      purchases: [
        {
          id: 'l',
          quantity: 5,
          allocated: 3,
          writtenOff: 1,
          unitCost: { amountMinor: '300', currency: 'USD' },
          exchangeRate: '5.3333333333',
          purchasedAt: '2026-12-12T15:00:00.000Z',
          costMinor: '8000',
        },
      ],
    },
  ],
  orders: [
    {
      orderId: 'o',
      orderNumber: 7,
      customerName: 'João',
      units: 3,
      allocated: 3,
      totalMinor: '15000',
      balanceMinor: '5000',
    },
  ],
};

const result: CycleResultDto = {
  spentMinor: '8000',
  allocatedCostMinor: '4800',
  unallocatedCostMinor: '3200',
  revenueMinor: '15000',
  expensesMinor: '1000',
  marginMinor: '-250',
  expenses: [
    {
      id: 'e',
      cycleId: 'c',
      description: 'Frete',
      amount: { amountMinor: '1000', currency: 'BRL' },
      exchangeRate: '1',
      baseMinor: '1000',
      incurredOn: '2026-12-13',
    },
  ],
  suggestedRates: {},
  exchanges: [{ id: 'x', paidMinor: '540000', usdMinor: '100000', exchangedOn: '2026-12-12' }],
  listRate: '5.4',
  usdSpentMinor: '1500',
};

/** O valor de cada célula, sem o estilo; os títulos de bloco ficam de fora. */
const values = (sheets: ReturnType<typeof cycleReport>, name: string) =>
  sheets
    .find((sheet) => sheet.name === name)!
    .rows.flatMap((row) => ('section' in row ? [] : ['strong' in row ? row.strong : row]))
    .map((row) =>
      row.map((cell) => (cell !== null && typeof cell === 'object' ? cell.value : cell)),
    );

describe('trip report', () => {
  const sheets = cycleReport(cycle, result, 'BRL');

  it('has one sheet for each part of the trip', () => {
    expect(sheets.map((sheet) => sheet.name)).toEqual([
      'Resumo',
      'Produtos',
      'Compras',
      'Despesas',
      'Câmbio',
      'Pedidos',
      'Sobras',
    ]);
  });

  it('keeps the currency and the rate of each purchase beside the cost in the base currency', () => {
    expect(values(sheets, 'Compras')[0]!.slice(3)).toEqual([
      5,
      '3.00',
      'USD',
      '5.3333333333',
      '80.00',
      3,
      1,
      1,
    ]);
    // Um arredondamento sobre as 2 unidades que não foram para pedidos.
    expect(values(sheets, 'Sobras')[0]!.slice(2)).toEqual([
      1,
      1,
      '3.00',
      'USD',
      '5.3333333333',
      '32.00',
    ]);
  });

  it('shows the exchanges and the dollars left over', () => {
    expect(values(sheets, 'Câmbio').at(-1)).toEqual(['Total', '5400.00', '1000.00']);
    const summary = Object.fromEntries(values(sheets, 'Resumo') as [string, string][]);
    expect(summary['Saldo em dólar (USD)']).toBe('985.00');
  });

  it('shows what each order paid and still owes', () => {
    expect(values(sheets, 'Pedidos')[0]).toEqual([7, 'João', 3, 3, '150.00', '100.00', '50.00']);
  });

  it('shows revenue and margin only to who sees profit', () => {
    const summary = (figures: CycleResultDto) =>
      Object.fromEntries(
        values(cycleReport(cycle, figures, 'BRL'), 'Resumo') as [string, string][],
      );
    expect(summary(result)['Margem (receita − custo − despesas)']).toBe('-2.50');
    const hidden = summary({ ...result, revenueMinor: null, marginMinor: null });
    expect(Object.keys(hidden).filter((label) => /Receita|Margem/.test(label))).toEqual([]);
  });

  it('writes a workbook that never runs a typed formula', () => {
    // Sem compressão, o XML de dentro do ZIP é legível.
    const file = new TextDecoder().decode(toXlsx(sheets));
    expect(file.startsWith('PK')).toBe(true);
    expect(file).toContain('<sheet name="Sobras" sheetId="7" r:id="rId7"/>');
    expect(file).toContain(
      't="inlineStr"><is><t xml:space="preserve">=Fone &lt;novo&gt; &amp; bom',
    );
    expect(file).not.toContain('<f>');
  });

  it('puts the store badge on every sheet, and leaves it out when there is none', () => {
    const file = new TextDecoder().decode(toXlsx(sheets, new Uint8Array([1, 2, 3])));
    expect(file).toContain('xl/media/badge.png');
    expect(file).toContain('xl/drawings/drawing7.xml');
    expect(new TextDecoder().decode(toXlsx(sheets))).not.toContain('<drawing');
  });
});
