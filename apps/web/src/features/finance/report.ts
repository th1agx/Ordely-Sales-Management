import type { FinanceDto } from '@ordely/contracts';
import { monthName } from '@/features/dashboard/months';
import { balance, cash, day, money, share, sum } from '@/lib/sheet-cells';
import type { Sheet } from '@/lib/xlsx';
import { ENTRY_LABELS, entryDetail } from './labels';

/** Quem deve, do maior saldo para o menor, com a parte de cada um no total. */
export function receivablesReport(finance: FinanceDto, base: string): Sheet[] {
  const total = sum(finance.receivables, (row) => row.balanceMinor);
  return [
    {
      name: 'A receber',
      title: 'A receber por cliente',
      subtitle: `Valores em ${base}`,
      header: ['Cliente', 'Pedidos', `A receber (${base})`, 'Parte do total'],
      rows:
        finance.receivables.length === 0
          ? []
          : [
              ...finance.receivables.map((row) => [
                row.customerName,
                row.orders,
                money(row.balanceMinor, base),
                share(row.balanceMinor, total),
              ]),
              {
                strong: [
                  'Total',
                  finance.receivables.reduce((orders, row) => orders + row.orders, 0),
                  money(total, base),
                  null,
                ],
              },
            ],
      bars: [3],
      empty: 'Ninguém está devendo.',
    },
  ];
}

/** O mês do financeiro: o resumo, cada movimento e quem deve. */
export function financeReport(finance: FinanceDto, base: string): Sheet[] {
  const month = monthName(finance.month);
  const total = (minor: string) => cash(minor, base);
  return [
    {
      name: 'Resumo',
      title: `Financeiro de ${month}`,
      subtitle: `Valores em ${base}`,
      figures: [
        { label: 'Entradas', value: total(finance.inflowMinor) },
        { label: 'Saídas', value: total(finance.outflowMinor) },
        { label: 'Entradas menos saídas', value: balance(finance.netMinor, base) },
      ],
      rows: [
        { section: 'Entradas' },
        ['Recebido de pedidos', total(finance.receivedMinor)],
        ['Retido de cancelados', total(finance.retainedMinor)],
        { strong: ['Total de entradas', total(finance.inflowMinor)] },
        { section: 'Saídas' },
        ['Compras', total(finance.purchasesMinor)],
        ['Despesas', total(finance.expensesMinor)],
        { strong: ['Total de saídas', total(finance.outflowMinor)] },
        { section: 'Clientes' },
        ['Clientes que devem', finance.receivables.length],
        { strong: ['A receber', total(finance.receivableMinor)] },
      ],
    },
    {
      name: 'Movimentos',
      title: `Movimentos de ${month}`,
      subtitle: `Valores em ${base}`,
      header: [
        'Data',
        'Tipo',
        'Descrição',
        'Detalhe',
        `Valor (${base})`,
        'Na moeda da compra',
        'Moeda',
        'Código da transação',
      ],
      rows:
        finance.entries.length === 0
          ? []
          : [
              ...finance.entries.map((entry) => [
                day(entry.date),
                ENTRY_LABELS[entry.kind],
                entry.title,
                entryDetail(entry),
                entry.amountMinor.startsWith('-')
                  ? money(entry.amountMinor, base)
                  : { ...money(entry.amountMinor, base), color: 'accentText' as const },
                entry.foreign ? money(entry.foreign.amountMinor, entry.foreign.currency) : null,
                entry.foreign?.currency ?? null,
                entry.transactionId,
              ]),
              {
                strong: [
                  'Entradas menos saídas',
                  null,
                  null,
                  null,
                  money(finance.netMinor, base),
                  null,
                  null,
                  null,
                ],
              },
            ],
      empty: 'Nenhum dinheiro entrou ou saiu neste mês.',
    },
    ...receivablesReport(finance, base),
  ];
}
