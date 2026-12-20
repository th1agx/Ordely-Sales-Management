import type { CycleDto, CycleResultDto, CycleRowDto, PurchaseDto } from '@ordely/contracts';
import { costInBase } from '@ordely/domain';
import { asCurrency, balance, cash, date, day, money, rate, sum } from '@/lib/sheet-cells';
import type { Cell, Row, Sheet } from '@/lib/xlsx';
import { STATE_LABELS, byCategory, waitingFor } from './list-logic';

const surplusOf = (purchase: PurchaseDto): number =>
  purchase.quantity - purchase.allocated - purchase.writtenOff;

/** A linha de total só entra quando há o que somar. */
const withTotal = (rows: readonly (readonly Cell[])[], total: readonly Cell[]): Row[] =>
  rows.length === 0 ? [] : [...rows, { strong: total }];

const subtitleOf = (cycle: CycleDto, base: string) =>
  [
    `Lista nº ${cycle.number}`,
    `Início ${cycle.startsOn.split('-').reverse().join('/')}`,
    cycle.status === 'open' ? 'Aberta' : 'Fechada',
    `Totais em ${base}`,
  ].join('  ·  ');

/** O que comprar, quanto falta gastar e quem espera: a planilha da lista aberta. */
export function cycleList(cycle: CycleDto, base: string): Sheet[] {
  const rows = byCategory(cycle.rows).flatMap(([category, group]) =>
    group.map((row) => ({ category, row })),
  );
  const total = (pick: (row: CycleRowDto) => number) =>
    cycle.rows.reduce((units, row) => units + pick(row), 0);
  return [
    {
      name: 'Produtos',
      title: cycle.name,
      subtitle: subtitleOf(cycle, base),
      header: [
        'Categoria',
        'Produto',
        'SKU',
        'Pedido',
        'Comprado',
        'Falta',
        'Situação',
        'Custo estimado un.',
        'Moeda',
        `Falta gastar (${base})`,
        `Gasto (${base})`,
        'Quem espera',
      ],
      rows: withTotal(
        rows.map(({ category, row }) => [
          category,
          row.name,
          row.sku,
          row.needed,
          row.bought,
          row.missing,
          STATE_LABELS[row.state],
          row.estimatedUnitCost
            ? money(row.estimatedUnitCost.amountMinor, row.estimatedUnitCost.currency)
            : null,
          row.estimatedUnitCost?.currency ?? null,
          row.remainingEstimateMinor === null ? null : money(row.remainingEstimateMinor, base),
          money(row.spentMinor, base),
          waitingFor(row),
        ]),
        [
          'Total',
          null,
          null,
          total((row) => row.needed),
          total((row) => row.bought),
          total((row) => row.missing),
          null,
          null,
          null,
          money(
            sum(cycle.rows, (row) => row.remainingEstimateMinor ?? '0'),
            base,
          ),
          money(
            sum(cycle.rows, (row) => row.spentMinor),
            base,
          ),
          null,
        ],
      ),
      empty: 'Nenhum produto nesta lista.',
    },
  ];
}

/**
 * O relatório completo de uma lista, com os valores do momento em que é baixado. Receita e
 * margem só entram para quem vê lucro: sem a permissão, a API as devolve nulas.
 */
export function cycleReport(cycle: CycleDto, result: CycleResultDto, base: string): Sheet[] {
  const amount = (minor: string | bigint) => money(minor, base);
  const rows = byCategory(cycle.rows).flatMap(([category, group]) =>
    group.map((row) => ({ category, row })),
  );
  const purchases = rows
    .flatMap(({ row }) => row.purchases.map((purchase) => ({ row, purchase })))
    .sort((a, b) => a.purchase.purchasedAt.localeCompare(b.purchase.purchasedAt));
  const leftovers = purchases.filter(({ purchase }) => purchase.quantity > purchase.allocated);
  const count = (pick: (item: (typeof rows)[number]) => number) =>
    rows.reduce((total, item) => total + pick(item), 0);
  const units = (row: CycleRowDto, pick: (purchase: PurchaseDto) => number) =>
    row.purchases.reduce((total, purchase) => total + pick(purchase), 0);
  /** Custo, na moeda da loja, de algumas unidades de uma compra. */
  const costOf = (purchase: PurchaseDto, quantity: number) =>
    costInBase({
      quantity,
      unitCostMinor: BigInt(purchase.unitCost.amountMinor),
      currency: asCurrency(purchase.unitCost.currency),
      baseCurrency: asCurrency(base),
      exchangeRate: purchase.exchangeRate,
    });

  const paid = (order: CycleDto['orders'][number]) =>
    BigInt(order.totalMinor) - BigInt(order.balanceMinor);
  const ordersTotal = sum(cycle.orders, (order) => order.totalMinor);
  const ordersBalance = sum(cycle.orders, (order) => order.balanceMinor);
  const expensesTotal = sum(result.expenses, (expense) => expense.baseMinor);

  const subtitle = subtitleOf(cycle, base);
  const sheet = (name: string, content: Omit<Sheet, 'name' | 'title' | 'subtitle'>): Sheet => ({
    name,
    title: name === 'Resumo' ? cycle.name : `${name} · ${cycle.name}`,
    subtitle,
    ...content,
  });

  const total = (minor: string | bigint) => cash(minor, base);
  const summary: Row[] = [{ section: 'Resultado' }];
  if (result.revenueMinor !== null) {
    summary.push(['Receita dos pedidos', total(result.revenueMinor)]);
  }
  summary.push(
    ['Custo do que foi para pedidos', total(result.allocatedCostMinor)],
    ['Despesas', total(result.expensesMinor)],
  );
  if (result.marginMinor !== null) {
    summary.push({
      strong: ['Margem (receita − custo − despesas)', balance(result.marginMinor, base)],
    });
  }
  const exchangedUsd = sum(result.exchanges, (exchange) => exchange.usdMinor);
  if (result.listRate !== null) {
    summary.push(
      { section: 'Câmbio' },
      ['Taxa média das trocas', rate(result.listRate)],
      ['Dólares trocados (USD)', cash(exchangedUsd, 'USD')],
      ['Gasto em dólar (USD)', cash(result.usdSpentMinor, 'USD')],
      ['Saldo em dólar (USD)', balance(exchangedUsd - BigInt(result.usdSpentMinor), 'USD')],
    );
  }
  summary.push(
    { section: 'Compras' },
    ['Gasto nas compras', total(result.spentMinor)],
    ['Sobras e baixas', total(result.unallocatedCostMinor)],
    ['Unidades pedidas', cycle.neededUnits],
    ['Unidades compradas', cycle.rows.reduce((total, row) => total + row.bought, 0)],
    ['Unidades que faltaram', cycle.missingUnits],
    { section: 'Clientes' },
    ['Total dos pedidos atendidos', total(ordersTotal)],
    ['Já pago', total(ordersTotal - ordersBalance)],
    { strong: ['A receber', total(ordersBalance)] },
  );

  const figures =
    result.revenueMinor !== null && result.marginMinor !== null
      ? [
          { label: 'Receita dos pedidos', value: total(result.revenueMinor) },
          { label: 'Margem da viagem', value: balance(result.marginMinor, base) },
          { label: 'A receber', value: total(ordersBalance) },
        ]
      : [
          { label: 'Gasto nas compras', value: total(result.spentMinor) },
          { label: 'Despesas', value: total(result.expensesMinor) },
          { label: 'A receber', value: total(ordersBalance) },
        ];

  return [
    sheet('Resumo', { figures, rows: summary }),
    sheet('Produtos', {
      header: [
        'Categoria',
        'Produto',
        'SKU',
        'Pedido',
        'Comprado',
        'Falta',
        'Sobra',
        'Baixa',
        'Situação',
        `Gasto (${base})`,
        'Observação',
      ],
      rows: withTotal(
        rows.map(({ category, row }) => [
          category,
          row.name,
          row.sku,
          row.needed,
          row.bought,
          row.missing,
          units(row, surplusOf),
          units(row, (purchase) => purchase.writtenOff),
          STATE_LABELS[row.state],
          amount(row.spentMinor),
          row.notes,
        ]),
        [
          'Total',
          null,
          null,
          count(({ row }) => row.needed),
          count(({ row }) => row.bought),
          count(({ row }) => row.missing),
          count(({ row }) => units(row, surplusOf)),
          count(({ row }) => units(row, (purchase) => purchase.writtenOff)),
          null,
          amount(sum(cycle.rows, (row) => row.spentMinor)),
          null,
        ],
      ),
      empty: 'Nenhum produto nesta lista.',
    }),
    sheet('Compras', {
      header: [
        'Data',
        'Produto',
        'SKU',
        'Unidades',
        'Custo unitário',
        'Moeda',
        'Taxa de câmbio',
        `Custo (${base})`,
        'Para pedidos',
        'Sobra',
        'Baixa',
      ],
      rows: withTotal(
        purchases.map(({ row, purchase }) => [
          date(new Date(purchase.purchasedAt)),
          row.name,
          row.sku,
          purchase.quantity,
          money(purchase.unitCost.amountMinor, purchase.unitCost.currency),
          purchase.unitCost.currency,
          rate(purchase.exchangeRate),
          amount(purchase.costMinor),
          purchase.allocated,
          surplusOf(purchase),
          purchase.writtenOff,
        ]),
        [
          'Total',
          null,
          null,
          purchases.reduce((units, { purchase }) => units + purchase.quantity, 0),
          null,
          null,
          null,
          amount(sum(purchases, ({ purchase }) => purchase.costMinor)),
          purchases.reduce((units, { purchase }) => units + purchase.allocated, 0),
          purchases.reduce((units, { purchase }) => units + surplusOf(purchase), 0),
          purchases.reduce((units, { purchase }) => units + purchase.writtenOff, 0),
        ],
      ),
      empty: 'Nenhuma compra registrada.',
    }),
    sheet('Despesas', {
      header: ['Data', 'Descrição', 'Valor', 'Moeda', 'Taxa de câmbio', `Valor (${base})`],
      rows: withTotal(
        result.expenses.map((expense) => [
          day(expense.incurredOn),
          expense.description,
          money(expense.amount.amountMinor, expense.amount.currency),
          expense.amount.currency,
          rate(expense.exchangeRate),
          amount(expense.baseMinor),
        ]),
        ['Total', null, null, null, null, amount(expensesTotal)],
      ),
      empty: 'Nenhuma despesa nesta lista.',
    }),
    sheet('Câmbio', {
      header: ['Data', `Pago (${base})`, 'Recebido (USD)'],
      rows: withTotal(
        result.exchanges.map((exchange) => [
          day(exchange.exchangedOn),
          amount(exchange.paidMinor),
          money(exchange.usdMinor, 'USD'),
        ]),
        [
          'Total',
          amount(sum(result.exchanges, (exchange) => exchange.paidMinor)),
          money(exchangedUsd, 'USD'),
        ],
      ),
      empty: 'Nenhuma troca de câmbio registrada.',
    }),
    sheet('Pedidos', {
      header: [
        'Pedido',
        'Cliente',
        'Unidades nesta lista',
        'Unidades compradas',
        `Total do pedido (${base})`,
        `Pago (${base})`,
        `Saldo (${base})`,
      ],
      rows: withTotal(
        cycle.orders.map((order) => [
          order.orderNumber,
          order.customerName,
          order.units,
          order.allocated,
          amount(order.totalMinor),
          amount(paid(order)),
          amount(order.balanceMinor),
        ]),
        [
          'Total',
          null,
          cycle.orders.reduce((units, order) => units + order.units, 0),
          cycle.orders.reduce((units, order) => units + order.allocated, 0),
          amount(ordersTotal),
          amount(ordersTotal - ordersBalance),
          amount(ordersBalance),
        ],
      ),
      empty: 'Nenhum pedido recebeu unidades desta lista.',
    }),
    sheet('Sobras', {
      header: [
        'Produto',
        'SKU',
        'Sobra',
        'Baixa',
        'Custo unitário',
        'Moeda',
        'Taxa de câmbio',
        `Custo parado ou baixado (${base})`,
      ],
      rows: withTotal(
        leftovers.map(({ row, purchase }) => [
          row.name,
          row.sku,
          surplusOf(purchase),
          purchase.writtenOff,
          money(purchase.unitCost.amountMinor, purchase.unitCost.currency),
          purchase.unitCost.currency,
          rate(purchase.exchangeRate),
          amount(costOf(purchase, purchase.quantity - purchase.allocated)),
        ]),
        [
          'Total',
          null,
          leftovers.reduce((units, { purchase }) => units + surplusOf(purchase), 0),
          leftovers.reduce((units, { purchase }) => units + purchase.writtenOff, 0),
          null,
          null,
          null,
          amount(
            sum(leftovers, ({ purchase }) =>
              costOf(purchase, purchase.quantity - purchase.allocated),
            ),
          ),
        ],
      ),
      empty: 'Não sobrou nada nesta viagem.',
    }),
  ];
}
