import { NotFoundException } from '@nestjs/common';
import type { CycleDto, CycleRowDto, CycleSummaryDto } from '@ordely/contracts';
import { type CurrencyCode, acquisitionState, costInBase, isCurrencyCode } from '@ordely/domain';
import type { Transaction } from '../orders/transaction.js';
import { freeDemand, baseCurrencyOf, listRateOf, suggestedRates } from './currency.js';
import { photoVersionOf } from '../catalog/photo.js';

type Reader = Pick<
  Transaction,
  | 'purchaseCycle'
  | 'cycleProduct'
  | 'purchaseLine'
  | 'orderItem'
  | 'order'
  | 'allocation'
  | 'organization'
  | 'currencyRate'
  | 'marketQuote'
  | 'cycleExchange'
>;

const itemSelect = {
  id: true,
  productId: true,
  orderId: true,
  quantity: true,
  allocatedQuantity: true,
  deliveredQuantity: true,
  purchaseCycleId: true,
  order: { select: { number: true, confirmedAt: true, customer: { select: { name: true } } } },
} as const;

const asCurrency = (code: string): CurrencyCode => (isCurrencyCode(code) ? code : 'BRL');

function group<Row>(rows: readonly Row[], key: (row: Row) => string): Map<string, Row[]> {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const list = groups.get(key(row));
    if (list) list.push(row);
    else groups.set(key(row), [row]);
  }
  return groups;
}

/**
 * A lista de compras de um ciclo, calculada a partir das compras, alocações e itens: nada do
 * que ela mostra é guardado, exceto a necessidade fotografada no fechamento (PRODUCT §6.5).
 */
export async function readCycle(db: Reader, cycleId: string): Promise<CycleDto> {
  const cycle = await db.purchaseCycle.findUnique({ where: { id: cycleId } });
  if (!cycle) throw new NotFoundException();
  const open = cycle.status === 'open';
  const base = asCurrency(await baseCurrencyOf(db));

  const planned = await db.cycleProduct.findMany({
    where: { purchaseCycleId: cycleId },
    include: {
      product: {
        select: {
          name: true,
          sku: true,
          estimatedCostMinor: true,
          estimatedCostCurrency: true,
          category: { select: { name: true } },
          photo: { select: { updatedAt: true } },
        },
      },
    },
  });
  const lines = await db.purchaseLine.findMany({
    where: { purchaseCycleId: cycleId },
    orderBy: [{ purchasedAt: 'asc' }, { id: 'asc' }],
  });
  // Num ciclo fechado, os itens podem já ter ido para outro: valem as alocações dele.
  const inCycle = open
    ? await db.orderItem.findMany({
        where: { purchaseCycleId: cycleId, order: { lifecycle: 'confirmed' } },
        select: itemSelect,
      })
    : [];
  const fromCycle = await db.allocation.findMany({
    where: { line: { purchaseCycleId: cycleId } },
    select: { quantity: true, item: { select: itemSelect } },
  });
  const listRate = await listRateOf(db, cycleId);
  const rates: Record<string, string> = {
    ...(await suggestedRates(db)),
    ...(listRate ? { USD: listRate } : {}),
  };

  const waiting = group(inCycle, (item) => item.productId);
  const received = group(fromCycle, (allocation) => allocation.item.productId);
  const bought = group(lines, (line) => line.productId);

  const rows: CycleRowDto[] = planned.map((row) => {
    const items = waiting.get(row.productId) ?? [];
    const allocations = received.get(row.productId) ?? [];
    const purchases = bought.get(row.productId) ?? [];

    const allocated = allocations.reduce((sum, allocation) => sum + allocation.quantity, 0);
    const pending = items.reduce((sum, item) => sum + item.quantity - item.allocatedQuantity, 0);
    const needed = open ? pending + allocated : (row.neededQuantityAtClose ?? allocated);
    const missing = Math.max(0, open ? pending : needed - allocated);
    const total = purchases.reduce((sum, line) => sum + line.quantity, 0);

    const own = row.estimatedUnitCostMinor !== null;
    const unitMinor = own ? row.estimatedUnitCostMinor : row.product.estimatedCostMinor;
    const unitCurrency = own ? row.estimatedCurrency : row.product.estimatedCostCurrency;
    const rate = unitCurrency === base ? '1' : unitCurrency ? rates[unitCurrency] : undefined;
    const remaining =
      missing === 0 || row.unavailable
        ? 0n
        : unitMinor !== null && unitCurrency && rate
          ? costInBase({
              quantity: missing,
              unitCostMinor: unitMinor,
              currency: asCurrency(unitCurrency),
              baseCurrency: base,
              exchangeRate: rate,
            })
          : null;

    const priced = purchases.map((line) => ({
      id: line.id,
      quantity: line.quantity,
      allocated: line.allocatedQuantity,
      writtenOff: line.writtenOffQuantity,
      unitCost: { amountMinor: String(line.unitCostMinor), currency: line.currency },
      exchangeRate: line.exchangeRate.toFixed(),
      purchasedAt: line.purchasedAt.toISOString(),
      costMinor: String(
        costInBase({
          quantity: line.quantity,
          unitCostMinor: line.unitCostMinor,
          currency: asCurrency(line.currency),
          baseCurrency: base,
          exchangeRate: line.exchangeRate.toFixed(),
        }),
      ),
    }));

    const everyone = new Map(
      [...items, ...allocations.map((allocation) => allocation.item)].map((item) => [
        item.id,
        item,
      ]),
    );
    const demands = [...everyone.values()]
      .sort(
        (a, b) =>
          a.order.confirmedAt!.getTime() - b.order.confirmedAt!.getTime() ||
          a.order.number - b.order.number,
      )
      .map((item) => ({
        itemId: item.id,
        orderId: item.orderId,
        orderNumber: item.order.number,
        customerName: item.order.customer.name,
        confirmedAt: item.order.confirmedAt!.toISOString(),
        quantity: item.quantity,
        pending: item.quantity - item.allocatedQuantity,
        allocated: item.allocatedQuantity,
        delivered: item.deliveredQuantity,
        inCycle: item.purchaseCycleId === cycleId,
      }));

    return {
      productId: row.productId,
      name: row.product.name,
      sku: row.product.sku,
      categoryName: row.product.category?.name ?? null,
      photoVersion: photoVersionOf(row.product.photo),
      needed,
      missing,
      bought: total,
      state: acquisitionState({
        needed,
        // Sem demanda (compra de um produto fora da lista), vale o que foi comprado.
        bought: needed === 0 ? total : needed - missing,
        markedUnavailable: row.unavailable,
      }),
      unavailable: row.unavailable,
      notes: row.notes,
      estimatedUnitCost:
        unitMinor !== null && unitCurrency
          ? { amountMinor: String(unitMinor), currency: unitCurrency }
          : null,
      estimateFromList: own,
      remainingEstimateMinor: remaining === null ? null : String(remaining),
      spentMinor: String(priced.reduce((sum, line) => sum + BigInt(line.costMinor), 0n)),
      demands,
      purchases: priced,
    };
  });
  rows.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  const outside = open
    ? await db.orderItem.findMany({
        where: { ...freeDemand(), allocatedQuantity: { lt: db.orderItem.fields.quantity } },
        distinct: ['orderId'],
        select: { orderId: true },
      })
    : [];

  return {
    ...summaryOf(cycle, rows),
    rows,
    suggestedRates: rates,
    listRate,
    ordersOutside: outside.length,
    orders: await ordersOf(db, rows),
  };
}

/** Os pedidos da lista: o que foi pedido nela e o que já foi comprado para cada um. */
async function ordersOf(db: Reader, rows: readonly CycleRowDto[]): Promise<CycleDto['orders']> {
  const units = new Map<string, { units: number; allocated: number }>();
  for (const demand of rows.flatMap((row) => row.demands)) {
    const current = units.get(demand.orderId) ?? { units: 0, allocated: 0 };
    current.units += demand.quantity;
    current.allocated += demand.allocated;
    units.set(demand.orderId, current);
  }
  const orders = await db.order.findMany({
    where: { id: { in: [...units.keys()] } },
    orderBy: { number: 'asc' },
    select: {
      id: true,
      number: true,
      totalMinor: true,
      paidMinor: true,
      customer: { select: { name: true } },
    },
  });
  return orders.map((order) => ({
    orderId: order.id,
    orderNumber: order.number,
    customerName: order.customer.name,
    ...units.get(order.id)!,
    totalMinor: String(order.totalMinor),
    balanceMinor: String(order.totalMinor - order.paidMinor),
  }));
}

function summaryOf(
  cycle: { id: string; number: number; name: string; startsOn: Date; status: 'open' | 'closed' },
  rows: readonly CycleRowDto[],
): CycleSummaryDto {
  const sum = (pick: (row: CycleRowDto) => bigint) =>
    String(rows.reduce((total, row) => total + pick(row), 0n));
  const wanted = rows.filter((row) => !row.unavailable);
  return {
    id: cycle.id,
    number: cycle.number,
    name: cycle.name,
    startsOn: cycle.startsOn.toISOString().slice(0, 10),
    status: cycle.status,
    products: rows.length,
    neededUnits: rows.reduce((total, row) => total + row.needed, 0),
    missingUnits: wanted.reduce((total, row) => total + row.missing, 0),
    spentMinor: sum((row) => BigInt(row.spentMinor)),
    remainingEstimateMinor: sum((row) => BigInt(row.remainingEstimateMinor ?? 0)),
    productsWithoutEstimate: wanted.filter((row) => row.remainingEstimateMinor === null).length,
  };
}
