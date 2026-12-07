import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { CycleResultDto, OrderResultDto } from '@ordely/contracts';
import {
  apportion,
  averageRate,
  costInBase,
  divideRoundHalfAwayFromZero,
  itemCost,
  orderResult,
} from '@ordely/domain';
import { MarketQuotes } from '../../infrastructure/market-quotes.js';
import { TenantContext } from '../../infrastructure/tenant-context.js';
import { TENANT_PRISMA, type TenantPrisma } from '../../infrastructure/tenant-prisma.js';
import { baseCurrencyOf, suggestedRates } from '../purchasing/currency.js';
import { asCurrency, toExpense, totalOf } from '../purchasing/expense-view.js';

const lineSelect = {
  purchaseCycleId: true,
  unitCostMinor: true,
  currency: true,
  exchangeRate: true,
} as const;

interface Line {
  unitCostMinor: bigint;
  currency: string;
  exchangeRate: { toFixed(): string };
}

/**
 * Custos e lucro, sempre calculados na consulta a partir das compras, alocações e despesas:
 * corrigir uma compra muda o resultado sem nenhuma escrita extra. É somente leitura e cruza
 * pedidos e compras (ARCHITECTURE §4).
 */
@Injectable()
export class ResultsService {
  constructor(
    @Inject(TENANT_PRISMA) private readonly prisma: TenantPrisma,
    private readonly tenant: TenantContext,
    private readonly quotes: MarketQuotes,
  ) {}

  private seesProfit(): boolean {
    return this.tenant.can('profit.read');
  }

  async order(orderId: string): Promise<OrderResultDto> {
    await this.quotes.ensureFresh(this.prisma);
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: {
          orderBy: { position: 'asc' },
          include: {
            product: { select: { estimatedCostMinor: true, estimatedCostCurrency: true } },
            allocations: { select: { quantity: true, line: { select: lineSelect } } },
          },
        },
      },
    });
    if (!order) throw new NotFoundException();
    const base = await baseCurrencyOf(this.prisma);
    const rates = await suggestedRates(this.prisma);
    const planned = await this.prisma.cycleProduct.findMany({
      where: {
        cycle: { status: 'open' },
        productId: { in: order.items.map((item) => item.productId) },
        estimatedUnitCostMinor: { not: null },
      },
    });
    const listEstimate = new Map(
      planned.map((row) => [`${row.purchaseCycleId}:${row.productId}`, row]),
    );

    const items = order.items.map((item) => {
      const allocatedCostMinor = item.allocations.reduce(
        (sum, allocation) => sum + this.cost(allocation.quantity, allocation.line, base),
        0n,
      );
      // O custo digitado na lista aberta em que o item está vale mais que o do produto.
      const own = listEstimate.get(`${item.purchaseCycleId}:${item.productId}`);
      const unit = own?.estimatedUnitCostMinor ?? item.product.estimatedCostMinor;
      const currency = own ? own.estimatedCurrency : item.product.estimatedCostCurrency;
      const rate = currency === base ? '1' : currency ? rates[currency] : undefined;
      const pending = item.quantity - item.allocatedQuantity;
      const pendingEstimateMinor =
        unit !== null && currency && rate
          ? costInBase({
              quantity: pending,
              unitCostMinor: unit,
              currency: asCurrency(currency),
              baseCurrency: asCurrency(base),
              exchangeRate: rate,
            })
          : null;
      return {
        itemId: item.id,
        productName: item.productName,
        sources: item.allocations.map(({ quantity, line }) => ({
          quantity,
          unitCost: { amountMinor: String(line.unitCostMinor), currency: line.currency },
          exchangeRate: line.exchangeRate.toFixed(),
        })),
        ...itemCost({
          quantity: item.quantity,
          allocatedQuantity: item.allocatedQuantity,
          allocatedCostMinor,
          pendingEstimateMinor,
        }),
      };
    });

    const applies = order.lifecycle === 'confirmed';
    const cycleIds = [
      ...new Set(
        order.items.flatMap((item) =>
          item.allocations.flatMap((allocation) => allocation.line.purchaseCycleId ?? []),
        ),
      ),
    ];
    let expenses = 0n;
    for (const cycleId of applies ? cycleIds : []) {
      expenses += (await this.shares(cycleId, base)).get(orderId) ?? 0n;
    }
    const result = orderResult(order.totalMinor, expenses, items);
    const text = (value: bigint | null) => (applies && value !== null ? String(value) : null);

    return {
      totalMinor: String(order.totalMinor),
      applies,
      estimatedCostMinor: text(result.estimatedCostMinor),
      realizedCostMinor: text(result.realizedCostMinor),
      expensesMinor: String(expenses),
      estimatedProfitMinor: this.seesProfit() ? text(result.estimatedProfitMinor) : null,
      realizedProfitMinor: this.seesProfit() ? text(result.realizedProfitMinor) : null,
      items: items.map((item) => ({
        itemId: item.itemId,
        productName: item.productName,
        estimatedCostMinor: text(item.estimatedMinor),
        realizedCostMinor: text(item.realizedMinor),
        sources: item.sources,
      })),
    };
  }

  async cycle(cycleId: string): Promise<CycleResultDto> {
    await this.quotes.ensureFresh(this.prisma);
    const cycle = await this.prisma.purchaseCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException();
    const base = await baseCurrencyOf(this.prisma);
    const lines = await this.prisma.purchaseLine.findMany({ where: { purchaseCycleId: cycleId } });
    const allocations = await this.allocationsOf(cycleId);
    const expenses = (
      await this.prisma.expense.findMany({
        where: { purchaseCycleId: cycleId },
        orderBy: [{ incurredOn: 'asc' }, { createdAt: 'asc' }],
      })
    ).map((row) => toExpense(row, base));

    const total = (values: bigint[]) => values.reduce((sum, value) => sum + value, 0n);
    const spent = total(lines.map((line) => this.cost(line.quantity, line, base)));
    const unallocated = total(
      lines.map((line) => this.cost(line.quantity - line.allocatedQuantity, line, base)),
    );
    const allocatedCost = total(
      allocations.map((allocation) => this.cost(allocation.quantity, allocation.line, base)),
    );

    // Receita da lista: a parte do total de cada pedido, já com o desconto, que corresponde
    // às unidades compradas aqui.
    const sold = new Map<string, { value: bigint; total: bigint; subtotal: bigint }>();
    for (const { quantity, item } of allocations) {
      const current = sold.get(item.orderId) ?? {
        value: 0n,
        total: item.order.totalMinor,
        subtotal: item.order.subtotalMinor,
      };
      current.value += item.unitPriceMinor * BigInt(quantity);
      sold.set(item.orderId, current);
    }
    const revenue = total(
      [...sold.values()].map((order) =>
        order.subtotal === 0n
          ? 0n
          : divideRoundHalfAwayFromZero(order.total * order.value, order.subtotal),
      ),
    );
    const spentOnExpenses = totalOf(expenses);
    const exchanges = await this.prisma.cycleExchange.findMany({
      where: { purchaseCycleId: cycleId },
      orderBy: [{ exchangedOn: 'asc' }, { createdAt: 'asc' }],
    });
    const listRate = averageRate(
      exchanges.map((row) => ({ paidMinor: row.paidMinor, receivedMinor: row.usdMinor })),
      asCurrency(base),
      'USD',
    );
    const usdSpent = total([
      ...lines.flatMap((line) =>
        line.currency === 'USD' ? [line.unitCostMinor * BigInt(line.quantity)] : [],
      ),
      ...expenses.flatMap((expense) =>
        expense.amount.currency === 'USD' ? [BigInt(expense.amount.amountMinor)] : [],
      ),
    ]);

    return {
      spentMinor: String(spent),
      allocatedCostMinor: String(allocatedCost),
      unallocatedCostMinor: String(unallocated),
      revenueMinor: this.seesProfit() ? String(revenue) : null,
      expensesMinor: String(spentOnExpenses),
      marginMinor: this.seesProfit() ? String(revenue - allocatedCost - spentOnExpenses) : null,
      expenses,
      suggestedRates: {
        ...(await suggestedRates(this.prisma)),
        ...(listRate ? { USD: listRate } : {}),
      },
      exchanges: exchanges.map((row) => ({
        id: row.id,
        paidMinor: String(row.paidMinor),
        usdMinor: String(row.usdMinor),
        exchangedOn: row.exchangedOn.toISOString().slice(0, 10),
      })),
      listRate,
      usdSpentMinor: String(usdSpent),
    };
  }

  /** As despesas da lista repartidas pelo custo comprado para cada pedido (D3). */
  private async shares(cycleId: string, base: string): Promise<Map<string, bigint>> {
    const rows = await this.prisma.expense.findMany({ where: { purchaseCycleId: cycleId } });
    if (rows.length === 0) return new Map();
    const weights = new Map<string, bigint>();
    for (const { quantity, line, item } of await this.allocationsOf(cycleId)) {
      const cost = this.cost(quantity, line, base);
      weights.set(item.orderId, (weights.get(item.orderId) ?? 0n) + cost);
    }
    return apportion(totalOf(rows.map((row) => toExpense(row, base))), weights);
  }

  /**
   * Lucro realizado de cada um dos pedidos entregues: total menos o custo comprado e a parte
   * das despesas de cada lista, calculada uma vez por lista.
   */
  async realizedProfits(
    orders: readonly { id: string; totalMinor: bigint }[],
  ): Promise<Map<string, bigint>> {
    const profits = new Map(orders.map((order) => [order.id, order.totalMinor]));
    if (orders.length === 0) return profits;
    const base = await baseCurrencyOf(this.prisma);
    const allocations = await this.prisma.allocation.findMany({
      where: { item: { orderId: { in: [...profits.keys()] } } },
      select: { quantity: true, line: { select: lineSelect }, item: { select: { orderId: true } } },
    });
    const subtract = (orderId: string, value: bigint) => {
      const current = profits.get(orderId);
      if (current !== undefined) profits.set(orderId, current - value);
    };
    for (const { quantity, line, item } of allocations) {
      subtract(item.orderId, this.cost(quantity, line, base));
    }
    const cycleIds = [
      ...new Set(allocations.flatMap((allocation) => allocation.line.purchaseCycleId ?? [])),
    ];
    for (const cycleId of cycleIds) {
      for (const [orderId, share] of await this.shares(cycleId, base)) subtract(orderId, share);
    }
    return profits;
  }

  private allocationsOf(cycleId: string) {
    return this.prisma.allocation.findMany({
      where: { line: { purchaseCycleId: cycleId } },
      select: {
        quantity: true,
        line: { select: lineSelect },
        item: {
          select: {
            orderId: true,
            unitPriceMinor: true,
            order: { select: { totalMinor: true, subtotalMinor: true } },
          },
        },
      },
    });
  }

  private cost(quantity: number, line: Line, base: string): bigint {
    return costInBase({
      quantity,
      unitCostMinor: line.unitCostMinor,
      currency: asCurrency(line.currency),
      baseCurrency: asCurrency(base),
      exchangeRate: line.exchangeRate.toFixed(),
    });
  }
}
