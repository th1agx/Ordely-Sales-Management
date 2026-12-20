import type { FinanceDto, FinanceEntryDto } from '@ordely/contracts';
import { describe, expect, it } from 'vitest';
import { type Cell, type Sheet, toXlsx } from '@/lib/xlsx';
import { FILTERS, entryDetail } from './labels';
import { financeReport, receivablesReport } from './report';

const entry = (changes: Partial<FinanceEntryDto>): FinanceEntryDto => ({
  id: '1',
  kind: 'payment',
  date: '2026-11-10',
  amountMinor: '5000',
  title: 'João',
  orderId: 'a',
  orderNumber: 3,
  cancelledOrder: false,
  method: 'pix',
  transactionId: null,
  cycleId: null,
  cycleName: null,
  quantity: null,
  foreign: null,
  ...changes,
});

const purchase = entry({
  kind: 'purchase',
  title: '=Fone',
  amountMinor: '-27500',
  orderId: null,
  orderNumber: null,
  method: null,
  quantity: 5,
  foreign: { amountMinor: '5000', currency: 'USD' },
});

const month: FinanceDto = {
  month: '2026-11',
  receivableMinor: '0',
  receivables: [],
  receivedMinor: '5000',
  retainedMinor: '0',
  inflowMinor: '5000',
  purchasesMinor: '27500',
  expensesMinor: '0',
  outflowMinor: '27500',
  netMinor: '-22500',
  entries: [],
};

const plain = (cell: Cell) => (cell !== null && typeof cell === 'object' ? cell.value : cell);
const valuesOf = (sheet: Sheet) =>
  sheet.rows
    .flatMap((row) => ('section' in row ? [] : ['strong' in row ? row.strong : row]))
    .map((row) => row.map(plain));

describe('finance', () => {
  it('describes each movement by what identifies it', () => {
    expect(entryDetail(entry({}))).toBe('Pedido #3 · Pix');
    expect(entryDetail(entry({ cancelledOrder: true }))).toBe('Pedido #3 · Pix · cancelado');
    expect(entryDetail(purchase)).toBe('5 un. · compra avulsa');
    expect(entryDetail(entry({ kind: 'expense', cycleName: null }))).toBe('despesa geral');
  });

  it('separates money coming in from money going out', () => {
    const entries = [entry({}), entry({ kind: 'refund' }), purchase];
    expect(entries.filter(FILTERS.in)).toHaveLength(2);
    expect(entries.filter(FILTERS.out)).toEqual([purchase]);
  });

  it('keeps the sign of each movement and never runs a typed name as a formula', () => {
    const sheets = financeReport({ ...month, entries: [purchase] }, 'BRL');
    expect(valuesOf(sheets[1]!)).toEqual([
      ['46336', 'Compra', '=Fone', '5 un. · compra avulsa', '-275.00', '50.00', 'USD', null],
      ['Entradas menos saídas', null, null, null, '-225.00', null, null, null],
    ]);
    const file = new TextDecoder().decode(toXlsx(sheets));
    expect(file).toContain('t="inlineStr"><is><t xml:space="preserve">=Fone');
    expect(file).not.toContain('<f>');
  });

  it('exports the transaction code to trace each payment', () => {
    const paid = entry({ transactionId: 'E18236120202612041500s0123456789' });
    const [, movements] = financeReport({ ...month, entries: [paid] }, 'BRL');
    expect(valuesOf(movements!)[0]!.at(-1)).toBe('E18236120202612041500s0123456789');
  });

  it('opens the month with the totals shown on screen', () => {
    const [summary] = financeReport(month, 'BRL');
    expect(summary!.figures!.map(({ label, value }) => [label, plain(value)])).toEqual([
      ['Entradas', '50.00'],
      ['Saídas', '275.00'],
      ['Entradas menos saídas', '-225.00'],
    ]);
  });

  it('exports who owes with the share of each customer', () => {
    const receivables = [
      { customerId: 'a', customerName: 'Maria', orders: 2, balanceMinor: '7500' },
      { customerId: 'b', customerName: 'João', orders: 1, balanceMinor: '2500' },
    ];
    const [sheet] = receivablesReport({ ...month, receivables }, 'BRL');
    expect(valuesOf(sheet!)).toEqual([
      ['Maria', 2, '75.00', '0.75'],
      ['João', 1, '25.00', '0.25'],
      ['Total', 3, '100.00', null],
    ]);
  });
});
