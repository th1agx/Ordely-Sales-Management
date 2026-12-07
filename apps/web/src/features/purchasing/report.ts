import type { CycleDto, CycleResultDto, CycleRowDto, PurchaseDto } from '@ordely/contracts';
import { type CurrencyCode, costInBase, currencyExponent, isCurrencyCode } from '@ordely/domain';
import type { Cell, Row, Sheet } from '@/lib/xlsx';
import { STATE_LABELS, byCategory } from './list-logic';

const asCurrency = (code: string): CurrencyCode => (isCurrencyCode(code) ? code : 'BRL');

function money(minor: string | bigint, currency: string): Cell {
  const exponent = currencyExponent(asCurrency(currency));
  const text = String(minor);
  if (exponent === 0) return { value: text, style: 'whole' };
  const negative = text.startsWith('-');
  const digits = (negative ? text.slice(1) : text).padStart(exponent + 1, '0');
  return {
    value: `${negative ? '-' : ''}${digits.slice(0, -exponent)}.${digits.slice(-exponent)}`,
    style: 'money',
  };
}

const rate = (value: string): Cell => ({ value, style: 'rate' });

/** O Excel conta os dias desde 30/12/1899. */
const date = (at: Date): Cell => ({
  value: String(
    (Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) - Date.UTC(1899, 11, 30)) / 86_400_000,
  ),
  style: 'date',
});
/** Uma data sem hora vale no calendário de quem a digitou, em qualquer fuso. */
const day = (iso: string): Cell => date(new Date(`${iso}T12:00:00`));

const sum = <Row>(rows: readonly Row[], pick: (row: Row) => string | bigint): bigint =>
  rows.reduce((total, row) => total + BigInt(pick(row)), 0n);

const surplusOf = (purchase: PurchaseDto): number =>
  purchase.quantity - purchase.allocated - purchase.writtenOff;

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

  const subtitle = [
    `Lista nº ${cycle.number}`,
    `Início ${cycle.startsOn.split('-').reverse().join('/')}`,
    cycle.status === 'open' ? 'Aberta' : 'Fechada',
    `Totais em ${base}`,
  ].join('   ·   ');
  const sheet = (name: string, content: Omit<Sheet, 'name' | 'title' | 'subtitle'>): Sheet => ({
    name,
    title: name === 'Resumo' ? cycle.name : `${name} · ${cycle.name}`,
    subtitle,
    ...content,
  });

  const summary: Row[] = [{ section: 'Resultado' }];
  if (result.revenueMinor !== null) {
    summary.push(['Receita dos pedidos', amount(result.revenueMinor)]);
  }
  summary.push(
    ['Custo do que foi para pedidos', amount(result.allocatedCostMinor)],
    ['Despesas', amount(result.expensesMinor)],
  );
  if (result.marginMinor !== null) {
    summary.push({ strong: ['Margem (receita − custo − despesas)', amount(result.marginMinor)] });
  }
  const exchangedUsd = sum(result.exchanges, (exchange) => exchange.usdMinor);
  if (result.listRate !== null) {
    summary.push(
      { section: 'Câmbio' },
      ['Taxa média das trocas', rate(result.listRate)],
      ['Dólares trocados (USD)', money(exchangedUsd, 'USD')],
      ['Gasto em dólar (USD)', money(result.usdSpentMinor, 'USD')],
      ['Saldo em dólar (USD)', money(exchangedUsd - BigInt(result.usdSpentMinor), 'USD')],
    );
  }
  summary.push(
    { section: 'Compras' },
    ['Gasto nas compras', amount(result.spentMinor)],
    ['Sobras e baixas', amount(result.unallocatedCostMinor)],
    ['Unidades pedidas', cycle.neededUnits],
    ['Unidades compradas', cycle.rows.reduce((total, row) => total + row.bought, 0)],
    ['Unidades que faltaram', cycle.missingUnits],
    { section: 'Clientes' },
    ['Total dos pedidos atendidos', amount(ordersTotal)],
    ['Já pago', amount(ordersTotal - ordersBalance)],
    { strong: ['A receber', amount(ordersBalance)] },
  );

  return [
    sheet('Resumo', { rows: summary }),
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
      rows: rows.map(({ category, row }) => [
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
      rows: purchases.map(({ row, purchase }) => [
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
      empty: 'Nenhuma compra registrada.',
    }),
    sheet('Despesas', {
      header: ['Data', 'Descrição', 'Valor', 'Moeda', 'Taxa de câmbio', `Valor (${base})`],
      rows: [
        ...result.expenses.map((expense) => [
          day(expense.incurredOn),
          expense.description,
          money(expense.amount.amountMinor, expense.amount.currency),
          expense.amount.currency,
          rate(expense.exchangeRate),
          amount(expense.baseMinor),
        ]),
        { strong: ['Total', null, null, null, null, amount(expensesTotal)] },
      ],
      empty: 'Nenhuma despesa nesta lista.',
    }),
    sheet('Câmbio', {
      header: ['Data', `Pago (${base})`, 'Recebido (USD)'],
      rows:
        result.exchanges.length === 0
          ? []
          : [
              ...result.exchanges.map((exchange) => [
                day(exchange.exchangedOn),
                amount(exchange.paidMinor),
                money(exchange.usdMinor, 'USD'),
              ]),
              {
                strong: [
                  'Total',
                  amount(sum(result.exchanges, (exchange) => exchange.paidMinor)),
                  money(exchangedUsd, 'USD'),
                ],
              },
            ],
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
      rows: [
        ...cycle.orders.map((order) => [
          order.orderNumber,
          order.customerName,
          order.units,
          order.allocated,
          amount(order.totalMinor),
          amount(paid(order)),
          amount(order.balanceMinor),
        ]),
        {
          strong: [
            'Total',
            null,
            null,
            null,
            amount(ordersTotal),
            amount(ordersTotal - ordersBalance),
            amount(ordersBalance),
          ],
        },
      ],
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
      rows: purchases
        .filter(({ purchase }) => purchase.quantity > purchase.allocated)
        .map(({ row, purchase }) => [
          row.name,
          row.sku,
          surplusOf(purchase),
          purchase.writtenOff,
          money(purchase.unitCost.amountMinor, purchase.unitCost.currency),
          purchase.unitCost.currency,
          rate(purchase.exchangeRate),
          amount(costOf(purchase, purchase.quantity - purchase.allocated)),
        ]),
      empty: 'Não sobrou nada nesta viagem.',
    }),
  ];
}
