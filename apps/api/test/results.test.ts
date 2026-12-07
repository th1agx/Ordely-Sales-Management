import { randomUUID } from 'node:crypto';
import type {
  CurrencyRatesDto,
  CycleDto,
  CycleResultDto,
  ExpenseListDto,
  OrderDto,
  OrderResultDto,
} from '@ordely/contracts';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MarketQuotes } from '../src/infrastructure/market-quotes.js';
import {
  type Client,
  type TestApp,
  createOrganization,
  createResource,
  createTestApp,
  databaseUrl,
  resetDatabase,
  signUp,
} from './support/app.js';

describe.skipIf(!databaseUrl)('costs, expenses and results', () => {
  let context: TestApp;
  let ana: Client;
  let fone: string;
  let caixa: string;

  beforeAll(async () => {
    context = await createTestApp();
  });
  beforeEach(async () => {
    await resetDatabase(context.prisma);
    // Fonte de cotações vazia, e sem a espera depois de uma falha de outro teste.
    context.quoteFeed.quotes = [];
    context.quoteFeed.failing = false;
    context.quoteFeed.calls = 0;
    Reflect.set(context.app.get(MarketQuotes), 'failedAt', 0);
    ana = await signUp(context, 'ana@teste.dev');
    await createOrganization(ana, 'Loja da Ana');
    fone = await createResource(ana, 'products', { name: 'Fone' });
    caixa = await createResource(ana, 'products', { name: 'Caixa' });
  });
  afterAll(() => context.app.close());

  const post = (path: string, body: object = {}, key: string = randomUUID()) =>
    ana.post(`/api/v1/${path}`).set('Idempotency-Key', key).send(body);
  const read = async <Body>(path: string) =>
    (await ana.get(`/api/v1/${path}`).expect(200)).body as Body;
  const resultOf = (order: OrderDto) => read<OrderResultDto>(`orders/${order.id}/result`);

  async function sell(
    items: [productId: string, quantity: number, price: string][],
    extra: object = {},
  ): Promise<OrderDto> {
    const customerId = await createResource(ana, 'customers', { name: 'Cliente' });
    const response = await post('orders', {
      customerId,
      items: items.map(([productId, quantity, unitPriceMinor]) => ({
        productId,
        quantity,
        unitPriceMinor,
      })),
      ...extra,
    }).expect(201);
    return response.body as OrderDto;
  }

  const newCycle = async () =>
    (await post('purchase-cycles', { name: 'Viagem', startsOn: '2026-12-12' }).expect(201))
      .body as CycleDto;
  const buy = async (
    cycle: CycleDto,
    productId: string,
    quantity: number,
    amountMinor: string,
    currency = 'BRL',
    exchangeRate?: string,
  ) =>
    (
      await post(`purchase-cycles/${cycle.id}/purchases`, {
        productId,
        quantity,
        unitCost: { amountMinor, currency },
        ...(exchangeRate ? { exchangeRate } : {}),
      }).expect(201)
    ).body.id as string;
  const expense = (body: object, key?: string) =>
    post(
      'expenses',
      { description: 'Frete', incurredOn: '2026-12-12', ...body },
      key ?? randomUUID(),
    );
  const brl = (amountMinor: string) => ({ amount: { amountMinor, currency: 'BRL' } });

  it('adds the realized cost allocation by allocation, in guaranis and dollars', async () => {
    const order = await sell([
      [fone, 3, '10000'],
      [caixa, 2, '20000'],
    ]);
    const cycle = await newCycle();
    await buy(cycle, fone, 3, '150000', 'PYG', '0.00072');
    await buy(cycle, caixa, 1, '333', 'USD', '5.4321');
    await buy(cycle, caixa, 1, '1999', 'USD', '5.1');
    const result = await resultOf(order);
    // 3 × 150000 × 0,00072 = R$ 324,00; 3,33 × 5,4321 = 18,09; 19,99 × 5,1 = 101,95.
    expect(result).toMatchObject({
      realizedCostMinor: '44404',
      estimatedCostMinor: '44404',
      realizedProfitMinor: String(70000 - 44404),
    });
    expect(result.items.map((item) => item.realizedCostMinor)).toEqual(['32400', '12004']);
  });

  it('marks the cost as incomplete instead of counting it as zero', async () => {
    const order = await sell([
      [fone, 2, '10000'],
      [caixa, 1, '20000'],
    ]);
    expect(await resultOf(order)).toMatchObject({
      estimatedCostMinor: null,
      realizedCostMinor: null,
      estimatedProfitMinor: null,
    });
    await ana
      .patch(`/api/v1/products/${fone}`)
      .send({ estimatedCost: { amountMinor: '3000', currency: 'BRL' } })
      .expect(200);
    await ana
      .patch(`/api/v1/products/${caixa}`)
      .send({ estimatedCost: { amountMinor: '1000', currency: 'USD' } })
      .expect(200);
    // O custo em dólar continua incompleto enquanto não há taxa.
    expect((await resultOf(order)).estimatedCostMinor).toBeNull();
    await ana.put('/api/v1/currency-rates').send({ currency: 'USD', rate: '5' }).expect(200);
    expect(await resultOf(order)).toMatchObject({
      estimatedCostMinor: '11000',
      estimatedProfitMinor: '29000',
      realizedCostMinor: null,
    });
    // A estimativa digitada na lista vale mais que a do produto.
    const cycle = await newCycle();
    await ana
      .patch(`/api/v1/purchase-cycles/${cycle.id}/products/${fone}`)
      .send({ estimatedCost: { amountMinor: '4000', currency: 'BRL' } })
      .expect(200);
    expect((await resultOf(order)).estimatedCostMinor).toBe('13000');
  });

  it('has no result for drafts and cancelled orders', async () => {
    const draft = await sell([[fone, 1, '100']], { draft: true });
    expect(await resultOf(draft)).toMatchObject({ applies: false, estimatedProfitMinor: null });
    const cancelled = await sell([[fone, 1, '100']]);
    await post(`orders/${cancelled.id}/cancel`).expect(200);
    expect((await resultOf(cancelled)).applies).toBe(false);
  });

  it('splits the expenses of a list so that they add up exactly', async () => {
    const orders = [
      await sell([[fone, 1, '10000']]),
      await sell([[fone, 1, '10000']]),
      await sell([[fone, 1, '10000']]),
    ];
    const cycle = await newCycle();
    await buy(cycle, fone, 4, '3000');
    await expense({ cycleId: cycle.id, ...brl('1000') }).expect(201);
    await expense({
      cycleId: cycle.id,
      amount: { amountMinor: '200', currency: 'USD' },
      exchangeRate: '5',
    }).expect(201);
    const shares = await Promise.all(
      orders.map(async (o) => Number((await resultOf(o)).expensesMinor)),
    );
    expect(shares.reduce((a, b) => a + b)).toBe(2000);
    expect(shares.sort()).toEqual([666, 667, 667]);

    // A unidade que sobrou não leva despesa; ela entra no resultado da lista como sobra.
    const result = await read<CycleResultDto>(`purchase-cycles/${cycle.id}/result`);
    expect(result).toMatchObject({
      spentMinor: '12000',
      allocatedCostMinor: '9000',
      unallocatedCostMinor: '3000',
      revenueMinor: '30000',
      expensesMinor: '2000',
      marginMinor: '19000',
    });
    expect(result.expenses.map((e) => e.baseMinor)).toEqual(['1000', '1000']);
  });

  it('counts the discount in the revenue of a list', async () => {
    await sell(
      [
        [fone, 2, '10000'],
        [caixa, 2, '10000'],
      ],
      { discount: { type: 'amount', amountMinor: '4000' } },
    );
    const cycle = await newCycle();
    await buy(cycle, fone, 2, '5000');
    const result = await read<CycleResultDto>(`purchase-cycles/${cycle.id}/result`);
    expect(result.revenueMinor).toBe('18000');
  });

  it('applies the rate of the exchanges to the dollars of the list, and undoes it', async () => {
    await sell([[fone, 2, '20000']]);
    const cycle = await newCycle();
    await buy(cycle, fone, 2, '1000', 'USD', '5');
    const exchange = (
      await post(`purchase-cycles/${cycle.id}/exchanges`, {
        paidMinor: '5400',
        usdMinor: '1000',
        exchangedOn: '2026-12-12',
      }).expect(201)
    ).body.id as string;

    let result = await read<CycleResultDto>(`purchase-cycles/${cycle.id}/result`);
    // US$ 20 a 5,40; a troca não é despesa.
    expect(result).toMatchObject({
      listRate: '5.4',
      spentMinor: '10800',
      expensesMinor: '0',
      usdSpentMinor: '2000',
    });
    // Uma compra posterior segue a taxa das trocas, mesmo com outra digitada.
    await buy(cycle, caixa, 1, '1000', 'USD', '6');
    result = await read<CycleResultDto>(`purchase-cycles/${cycle.id}/result`);
    expect(result.spentMinor).toBe('16200');

    await ana.delete(`/api/v1/exchanges/${exchange}`).expect(204);
    result = await read<CycleResultDto>(`purchase-cycles/${cycle.id}/result`);
    expect(result).toMatchObject({ listRate: null, spentMinor: '16000', exchanges: [] });
  });

  it('recalculates the profit when a purchase is corrected, writing nothing else', async () => {
    const order = await sell([[fone, 2, '10000']]);
    const cycle = await newCycle();
    const purchase = await buy(cycle, fone, 2, '3000');
    expect((await resultOf(order)).realizedProfitMinor).toBe('14000');
    const before = await context.prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    await ana
      .patch(`/api/v1/purchases/${purchase}`)
      .send({ unitCost: { amountMinor: '8000', currency: 'BRL' } })
      .expect(204);
    expect((await resultOf(order)).realizedProfitMinor).toBe('4000');
    const after = await context.prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(after.updatedAt).toEqual(before.updatedAt);
  });

  it('records expenses once and keeps closed lists unchanged', async () => {
    const cycle = await newCycle();
    const key = randomUUID();
    const first = await expense({ cycleId: cycle.id, ...brl('500') }, key).expect(201);
    await expense({ cycleId: cycle.id, ...brl('500') }, key).expect(201);
    await expense({ cycleId: cycle.id, ...brl('600') }, key).expect(409);
    expect(await context.prisma.expense.count()).toBe(1);
    await expense({ ...brl('0') }).expect(400);
    await expense({ amount: { amountMinor: '1', currency: 'CNY' } }).expect(400);

    await post(`purchase-cycles/${cycle.id}/close`).expect(200);
    await expense({ cycleId: cycle.id, ...brl('1') }).expect(409);
    await ana.delete(`/api/v1/expenses/${first.body.id}`).expect(409);
  });

  it('lists general expenses by month, apart from the lists', async () => {
    const cycle = await newCycle();
    await expense({ cycleId: cycle.id, ...brl('999') }).expect(201);
    const kept = await expense({ ...brl('100'), incurredOn: '2026-12-01' }).expect(201);
    await expense({ ...brl('200'), incurredOn: '2026-12-31' }).expect(201);
    await expense({
      amount: { amountMinor: '1000', currency: 'CNY' },
      exchangeRate: '0.75',
      incurredOn: '2027-01-01',
    }).expect(201);
    const december = await read<{ totalMinor: string }>('expenses?month=2026-12');
    expect(december.totalMinor).toBe('300');
    expect((await read<{ totalMinor: string }>('expenses')).totalMinor).toBe('1050');
    await ana.delete(`/api/v1/expenses/${kept.body.id}`).expect(204);
    expect((await read<{ totalMinor: string }>('expenses?month=2026-12')).totalMinor).toBe('200');
  });

  it('suggests the rate the organization set, falling back to the last one used', async () => {
    const cycle = await newCycle();
    await buy(cycle, fone, 1, '100', 'USD', '5.5');
    const rates = () => read<CurrencyRatesDto>('currency-rates');
    expect(await rates()).toEqual({ settings: {}, suggested: { USD: '5.5' }, quotes: {} });
    const put = (currency: string, rate: string | null) =>
      ana.put('/api/v1/currency-rates').send({ currency, rate });
    await put('USD', '5.2').expect(200);
    expect(await rates()).toMatchObject({
      settings: { USD: { source: 'manual', rate: '5.2', markupPercent: '0' } },
      suggested: { USD: '5.2' },
    });
    await put('USD', null).expect(200);
    expect((await rates()).suggested).toEqual({ USD: '5.5' });
    await put('BRL', '1').expect(400);
  });

  describe('daily quotes', () => {
    const quotedAt = new Date('2026-12-03T16:21:06Z');
    const quote = (currency: string, kind: 'commercial' | 'tourism', rate: string) => ({
      currency,
      quoteCurrency: 'BRL',
      kind,
      rate,
      quotedAt,
    });
    const choose = (body: object) => ana.put('/api/v1/currency-rates').send(body);
    const rates = () => read<CurrencyRatesDto>('currency-rates');
    /** Faz as cotações guardadas passarem de meia hora. */
    const age = () =>
      context.prisma.marketQuote.updateMany({
        data: { fetchedAt: new Date(Date.now() - 60 * 60 * 1000) },
      });

    beforeEach(() => {
      context.quoteFeed.failing = false;
      context.quoteFeed.calls = 0;
      context.quoteFeed.quotes = [
        quote('USD', 'commercial', '5.6539'),
        quote('USD', 'tourism', '6.04958'),
        quote('PYG', 'commercial', '0.000913'),
      ];
    });

    it('follows the commercial quote when the store chose nothing', async () => {
      expect(await rates()).toMatchObject({
        settings: {},
        suggested: { USD: '5.6539', PYG: '0.000913' },
      });
      // Digitar a taxa fica acima da cotação; apagar volta para a comercial.
      await choose({ currency: 'USD', source: 'manual', rate: '5.2' }).expect(200);
      expect((await rates()).suggested.USD).toBe('5.2');
      await choose({ currency: 'USD', rate: null }).expect(200);
      expect((await rates()).suggested.USD).toBe('5.6539');
      expect(context.quoteFeed.calls).toBe(1);
    });

    it('follows the chosen quote with the store margin, with its source and time', async () => {
      await choose({ currency: 'USD', source: 'commercial' }).expect(200);
      expect(await rates()).toMatchObject({
        settings: { USD: { source: 'commercial', rate: null, markupPercent: '0' } },
        suggested: { USD: '5.6539' },
        quotes: {
          USD: {
            commercial: {
              rate: '5.6539',
              provider: 'awesomeapi',
              quotedAt: quotedAt.toISOString(),
            },
            tourism: { rate: '6.04958' },
          },
        },
      });
      await choose({ currency: 'USD', source: 'tourism', markupPercent: '4' }).expect(200);
      expect((await rates()).suggested).toEqual({ USD: '6.2915632', PYG: '0.000913' });
      // A cotação guardada vale por meia hora: nada de buscar a cada leitura.
      expect(context.quoteFeed.calls).toBe(1);
    });

    it('refuses quotes the source does not offer and typed rates in automatic mode', async () => {
      await choose({ currency: 'PYG', source: 'tourism' }).expect(400);
      await choose({ currency: 'USD', source: 'commercial', rate: '5' }).expect(400);
      await choose({ currency: 'USD', source: 'commercial', markupPercent: '101' }).expect(400);
      await choose({ currency: 'PYG', source: 'commercial', markupPercent: '2,5' }).expect(400);
    });

    it('updates order estimates by itself and never changes what was recorded', async () => {
      await ana
        .patch(`/api/v1/products/${fone}`)
        .send({ estimatedCost: { amountMinor: '1000', currency: 'USD' } })
        .expect(200);
      const order = await sell([[fone, 2, '20000']]);
      await expense({ amount: { amountMinor: '200', currency: 'USD' }, exchangeRate: '5.5' });
      // Sem escolha, vale a cotação comercial.
      expect((await resultOf(order)).estimatedCostMinor).toBe('11308');

      // A cotação muda: a próxima leitura depois de meia hora já usa a nova.
      context.quoteFeed.quotes = [quote('USD', 'commercial', '5.8')];
      await age();
      expect((await resultOf(order)).estimatedCostMinor).toBe('11600');
      const expenses = await read<ExpenseListDto>('expenses');
      expect(expenses.items[0]).toMatchObject({ exchangeRate: '5.5' });
    });

    it('keeps the last quote when the source is down', async () => {
      await choose({ currency: 'USD', source: 'commercial' }).expect(200);
      context.quoteFeed.failing = true;
      await age();
      expect((await rates()).suggested.USD).toBe('5.6539');
      // Depois de uma falha, espera antes de tentar de novo.
      await rates();
      expect(context.quoteFeed.calls).toBe(2);
    });
  });

  it('locks the currency once anything was bought or spent', async () => {
    await expense(brl('100')).expect(201);
    const response = await ana
      .patch('/api/v1/organizations/current')
      .send({ name: 'Loja da Ana', baseCurrency: 'USD' })
      .expect(409);
    expect(response.body.code).toBe('CURRENCY_LOCKED');
  });
});
