import { randomUUID } from 'node:crypto';
import type { OrderDto } from '@ordely/contracts';
import { financialStatus, fulfillmentStatus, itemSubtotal } from '@ordely/domain';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  type Client,
  type TestApp,
  addMember,
  createOrganization,
  createResource,
  createTestApp,
  databaseUrl,
  resetDatabase,
  signUp,
} from './support/app.js';

describe.skipIf(!databaseUrl)('orders', () => {
  let context: TestApp;
  let ana: Client;
  let joao: string;
  let fone: string;
  let relogio: string;

  beforeAll(async () => {
    context = await createTestApp();
  });
  beforeEach(async () => {
    await resetDatabase(context.prisma);
    ana = await signUp(context, 'ana@teste.dev');
    await createOrganization(ana, 'Loja da Ana');
    joao = await createResource(ana, 'customers', { name: 'João Silva' });
    fone = await createResource(ana, 'products', { name: 'Fone' });
    relogio = await createResource(ana, 'products', { name: 'Relógio' });
  });
  afterAll(() => context.app.close());

  const item = (productId: string, quantity = 1, unitPriceMinor = '1000') => ({
    productId,
    quantity,
    unitPriceMinor,
  });
  const draftBody = (extra: object = {}) => ({
    customerId: joao,
    items: [item(fone, 2, '5000')],
    ...extra,
  });
  const post = (path: string, body: object = {}, key: string = randomUUID()) =>
    ana.post(`/api/v1/orders${path}`).set('Idempotency-Key', key).send(body);
  const create = async (extra: object = {}) =>
    (await post('', draftBody(extra)).expect(201)).body as OrderDto;
  const read = async (id: string) =>
    (await ana.get(`/api/v1/orders/${id}`).expect(200)).body as OrderDto;
  const pay = (order: OrderDto, amountMinor: string, key?: string) =>
    post(`/${order.id}/payments`, { amountMinor, method: 'pix' }, key);
  const patch = (order: OrderDto, body: object, version = order.version) =>
    ana.patch(`/api/v1/orders/${order.id}`).set('If-Match', version).send(body);
  const itemsOf = (order: OrderDto) =>
    order.items.map(({ id, productId, quantity, unitPriceMinor }) => ({
      id,
      productId,
      quantity,
      unitPriceMinor,
    }));

  it('numbers orders in sequence and keeps the name and price as sold', async () => {
    const first = await create();
    const second = await create();
    expect([first.number, second.number]).toEqual([1, 2]);
    expect(first).toMatchObject({
      lifecycle: 'confirmed',
      fulfillmentStatus: 'awaiting_purchase',
      financialStatus: 'pending',
      currency: 'BRL',
      subtotalMinor: '10000',
      totalMinor: '10000',
      paidMinor: '0',
      items: [{ productName: 'Fone', sku: 'P01', quantity: 2, subtotalMinor: '10000' }],
    });
    await ana.patch(`/api/v1/products/${fone}`).send({ name: 'Fone novo' }).expect(200);
    expect((await read(first.id)).items[0]!.productName).toBe('Fone');
  });

  it('never repeats a number when orders are created at the same time', async () => {
    const orders = await Promise.all(Array.from({ length: 6 }, () => create()));
    expect(orders.map((order) => order.number).sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('applies discounts, rounding the percentage half up and never going negative', async () => {
    const percent = await create({
      items: [item(fone, 1, '1005')],
      discount: { type: 'percent', basisPoints: 1000 },
    });
    expect(percent).toMatchObject({ discountMinor: '101', totalMinor: '904' });
    const amount = await create({ discount: { type: 'amount', amountMinor: '10000' } });
    // Total zero (brinde) já nasce pago.
    expect(amount).toMatchObject({ totalMinor: '0', financialStatus: 'paid' });
    await post('', draftBody({ discount: { type: 'amount', amountMinor: '10001' } })).expect(400);
  });

  it('adds the fee to the total and keeps it when only the items change', async () => {
    const order = await create({ fee: { type: 'amount', amountMinor: '800' } });
    expect(order).toMatchObject({ feeMinor: '800', totalMinor: '10800' });
    const changed = await patch(order, { items: [item(fone, 1, '5000')] }).expect(200);
    expect(changed.body).toMatchObject({ feeMinor: '800', totalMinor: '5800' });
    const cleared = await patch(changed.body as OrderDto, { fee: null }).expect(200);
    expect(cleared.body).toMatchObject({ feeMinor: '0', totalMinor: '5000' });
  });

  it('validates the order', async () => {
    await post('', draftBody({ items: [] })).expect(400);
    await post('', draftBody({ items: [item(fone, 0)] })).expect(400);
    await post('', draftBody({ items: [item(fone, 1.5)] })).expect(400);
    await post('', draftBody({ items: [item(fone, 1, '-1')] })).expect(400);
    await post('', draftBody({ customerId: randomUUID() })).expect(400);
    await post('', draftBody({ items: [item(randomUUID())] })).expect(400);
    await ana.patch(`/api/v1/products/${fone}`).send({ active: false }).expect(200);
    await post('', draftBody()).expect(400);
    await ana.patch(`/api/v1/customers/${joao}`).send({ archived: true }).expect(200);
    await post('', draftBody({ items: [item(relogio)] })).expect(400);
  });

  it('creates a single order for a repeated request', async () => {
    const key = randomUUID();
    const [a, b] = await Promise.all([
      post('', draftBody(), key).expect(201),
      post('', draftBody(), key).expect(201),
    ]);
    expect(a.body.id).toBe(b.body.id);
    expect(await context.prisma.order.count()).toBe(1);
    // A mesma chave com outro pedido é engano, não repetição.
    const other = await post('', draftBody({ notes: 'outro' }), key).expect(409);
    expect(other.body.code).toBe('IDEMPOTENCY_CONFLICT');
    expect(await context.prisma.order.count()).toBe(1);
  });

  it('records the advance together with the order', async () => {
    const order = await create({ advance: { amountMinor: '3000', method: 'cash' } });
    expect(order).toMatchObject({ paidMinor: '3000', financialStatus: 'partially_paid' });
    await post('', draftBody({ advance: { amountMinor: '10001', method: 'pix' } })).expect(409);
    // Nada fica pela metade: o pedido recusado não existe e o número não é gasto.
    expect((await create()).number).toBe(2);
  });

  it('keeps drafts without demand or payments until they are confirmed', async () => {
    const draft = await create({ draft: true });
    expect(draft).toMatchObject({ lifecycle: 'draft', fulfillmentStatus: 'draft' });
    expect((await pay(draft, '100').expect(409)).body.code).toBe('ORDER_NOT_PAYABLE');
    await post('', draftBody({ draft: true, advance: { amountMinor: '1', method: 'pix' } })).expect(
      400,
    );
    const confirmed = await post(`/${draft.id}/confirm`).expect(200);
    expect(confirmed.body.fulfillmentStatus).toBe('awaiting_purchase');
    await post(`/${draft.id}/confirm`).expect(409);
  });

  it('records one payment for a repeated request', async () => {
    const order = await create();
    const key = randomUUID();
    await pay(order, '4000', key).expect(201);
    const repeated = await pay(order, '4000', key).expect(201);
    expect(repeated.body.payments).toHaveLength(1);
    expect(repeated.body.paidMinor).toBe('4000');
    expect((await pay(order, '5000', key).expect(409)).body.code).toBe('IDEMPOTENCY_CONFLICT');
    const other = await create();
    await pay(other, '4000', key).expect(409);
    await ana
      .post(`/api/v1/orders/${order.id}/payments`)
      .send({ amountMinor: '1', method: 'pix' })
      .expect(400);
  });

  it('keeps the transaction code the store typed, to trace the payment', async () => {
    const order = await create();
    const code = 'E18236120202612041500s0123456789';
    const paid = (
      await post(`/${order.id}/payments`, {
        amountMinor: '3000',
        method: 'pix',
        transactionId: ` ${code} `,
      }).expect(201)
    ).body as OrderDto;
    expect(paid.payments[0]!.transactionId).toBe(code);
    const plain = (await pay(order, '1000').expect(201)).body as OrderDto;
    expect(plain.payments.map((payment) => payment.transactionId).sort()).toEqual(
      [code, null].sort(),
    );
    await post(`/${order.id}/payments`, {
      amountMinor: '1000',
      method: 'pix',
      transactionId: 'x'.repeat(101),
    }).expect(400);
  });

  it('never receives more than the balance, even from two requests at once', async () => {
    const order = await create();
    expect((await pay(order, '10001').expect(409)).body.code).toBe('PAYMENT_ABOVE_BALANCE');
    await pay(order, '0').expect(400);
    const statuses = (await Promise.all([pay(order, '10000'), pay(order, '10000')])).map(
      (response) => response.status,
    );
    expect(statuses.sort()).toEqual([201, 409]);
    expect(await read(order.id)).toMatchObject({ paidMinor: '10000', financialStatus: 'paid' });
  });

  it('refunds up to what remains of each payment', async () => {
    const order = await create();
    const paid = (await pay(order, '6000').expect(201)).body as OrderDto;
    const paymentId = paid.payments[0]!.id;
    const refund = (amountMinor: string) =>
      post(`/${order.id}/payments/${paymentId}/refund`, { amountMinor });
    const after = (await refund('2000').expect(201)).body as OrderDto;
    expect(after).toMatchObject({ paidMinor: '4000', financialStatus: 'partially_paid' });
    expect(after.payments.find((p) => p.id === paymentId)!.refundableMinor).toBe('4000');
    expect((await refund('4001').expect(409)).body.code).toBe('REFUND_ABOVE_PAYMENT');
    // Um estorno não é estornado.
    const refundId = after.payments.find((p) => p.amountMinor === '-2000')!.id;
    await post(`/${order.id}/payments/${refundId}/refund`, { amountMinor: '1' }).expect(409);
  });

  it('deletes a payment only right after it was typed', async () => {
    const order = await create();
    const paid = (await pay(order, '1000').expect(201)).body as OrderDto;
    const [payment] = paid.payments;
    expect(payment!.deletableUntil).not.toBeNull();
    const removed = await ana
      .delete(`/api/v1/orders/${order.id}/payments/${payment!.id}`)
      .expect(200);
    expect(removed.body).toMatchObject({ paidMinor: '0', payments: [] });

    const again = (await pay(order, '1000').expect(201)).body as OrderDto;
    const id = again.payments[0]!.id;
    await context.prisma.payment.update({
      where: { id },
      data: { createdAt: new Date(Date.now() - 11 * 60 * 1000) },
    });
    const late = await ana.delete(`/api/v1/orders/${order.id}/payments/${id}`).expect(409);
    expect(late.body.code).toBe('PAYMENT_DELETE_EXPIRED');

    const fresh = (await pay(order, '500').expect(201)).body as OrderDto;
    const freshId = fresh.payments.find((p) => p.amountMinor === '500')!.id;
    await post(`/${order.id}/payments/${freshId}/refund`, { amountMinor: '100' }).expect(201);
    await ana.delete(`/api/v1/orders/${order.id}/payments/${freshId}`).expect(409);
  });

  it('edits only over the version that was read', async () => {
    const order = await create();
    await ana.patch(`/api/v1/orders/${order.id}`).send({ notes: 'x' }).expect(428);
    const updated = (await patch(order, { notes: 'Entregar sábado' }).expect(200)).body as OrderDto;
    expect(updated.version).not.toBe(order.version);
    const stale = await patch(order, { notes: 'Outra' }).expect(412);
    expect(stale.body.code).toBe('ORDER_CHANGED');
    // Um pagamento também muda a versão.
    await pay(updated, '100').expect(201);
    await patch(updated, { notes: 'Outra' }).expect(412);
  });

  it('adds, changes and removes items, recalculating the totals', async () => {
    const order = await create({ discount: { type: 'amount', amountMinor: '1000' } });
    const [first] = itemsOf(order);
    const changed = (
      await patch(order, {
        items: [{ ...first!, quantity: 3 }, item(relogio, 1, '2500')],
      }).expect(200)
    ).body as OrderDto;
    expect(changed).toMatchObject({
      subtotalMinor: '17500',
      discountMinor: '1000',
      totalMinor: '16500',
    });
    const trimmed = (
      await patch(changed, { items: [itemsOf(changed)[1]!], discount: null }).expect(200)
    ).body as OrderDto;
    expect(trimmed).toMatchObject({ totalMinor: '2500', items: [{ productName: 'Relógio' }] });
    await patch(trimmed, { items: [{ ...itemsOf(trimmed)[0]!, productId: fone }] }).expect(400);
  });

  it('never lets the total fall below what was paid', async () => {
    const order = await create();
    const paid = (await pay(order, '8000').expect(201)).body as OrderDto;
    const lower = await patch(paid, {
      items: [{ ...itemsOf(paid)[0]!, quantity: 1 }],
    }).expect(409);
    expect(lower.body.code).toBe('TOTAL_BELOW_PAID');
    await patch(paid, { discount: { type: 'percent', basisPoints: 2001 } }).expect(409);
    await patch(paid, { discount: { type: 'percent', basisPoints: 2000 } }).expect(200);
    expect((await read(order.id)).financialStatus).toBe('paid');
  });

  it('protects what was already allocated or delivered', async () => {
    const order = await create({ items: [item(fone, 3, '1000'), item(relogio, 1, '500')] });
    const [first, second] = itemsOf(order);
    // A alocação e a entrega entram na E5; aqui os contadores são postos direto no banco.
    await context.prisma.orderItem.update({
      where: { id: first!.id },
      data: { allocatedQuantity: 2, deliveredQuantity: 1 },
    });
    const code = async (body: object) => (await patch(order, body).expect(409)).body.code;
    expect(await code({ items: [{ ...first!, quantity: 1 }, second!] })).toBe(
      'ORDER_ITEM_BELOW_ALLOCATED',
    );
    expect(await code({ items: [second!] })).toBe('ORDER_ITEM_IN_USE');
    expect(await code({ items: [{ ...first!, unitPriceMinor: '900' }, second!] })).toBe(
      'ORDER_ITEM_DELIVERED',
    );
    const cancel = await post(`/${order.id}/cancel`).expect(409);
    expect(cancel.body.code).toBe('ORDER_HAS_DELIVERIES');
  });

  it('charges a fee per product and keeps the total in step with the quantities', async () => {
    const order = await create({
      items: [{ ...item(fone, 2, '1000'), unitFeeMinor: '100' }, item(relogio, 1, '500')],
      fee: { type: 'amount', amountMinor: '999' },
    });
    // A taxa do pedido inteiro é ignorada quando um produto tem a sua.
    expect(order).toMatchObject({ feeMinor: '200', totalMinor: '2700' });
    const [first, second] = itemsOf(order);
    const more = (
      await patch(order, {
        items: [{ ...first!, quantity: 3, unitFeeMinor: '100' }, second!],
      }).expect(200)
    ).body as OrderDto;
    expect(more).toMatchObject({ feeMinor: '300', totalMinor: '3800' });
    const none = (await patch(more, { items: [{ ...first!, quantity: 3 }, second!] }).expect(200))
      .body as OrderDto;
    expect(none).toMatchObject({ feeMinor: '0', totalMinor: '3500' });
  });

  it('takes back part of what was delivered and refunds it', async () => {
    const order = await create({ items: [item(fone, 3, '1000'), item(relogio, 1, '500')] });
    await pay(order, '3500').expect(201);
    const [first] = itemsOf(order);
    await context.prisma.orderItem.update({
      where: { id: first!.id },
      data: { allocatedQuantity: 1, deliveredQuantity: 1 },
    });
    const give = (body: object) => post(`/${order.id}/returns`, body);
    const over = await give({ items: [{ itemId: first!.id, quantity: 2 }], refundMinor: '0' });
    expect(over.status).toBe(409);
    expect(over.body.code).toBe('RETURN_TOO_MANY');
    // O pedido novo vale 2.500: guardar os 3.500 pagos não fecha a conta.
    const short = await give({ items: [{ itemId: first!.id, quantity: 1 }], refundMinor: '0' });
    expect(short.status).toBe(409);
    const done = (
      await give({
        items: [{ itemId: first!.id, quantity: 1 }],
        refundMinor: '1000',
        reason: 'Não gostou',
      }).expect(200)
    ).body as OrderDto;
    expect(done).toMatchObject({ totalMinor: '2500', paidMinor: '2500', financialStatus: 'paid' });
    expect(done.items.find((line) => line.id === first!.id)).toMatchObject({
      quantity: 2,
      deliveredQuantity: 0,
    });
    expect(done.payments.some((payment) => payment.amountMinor === '-1000')).toBe(true);
  });

  it('asks what to do with the money before cancelling', async () => {
    const order = await create({ advance: { amountMinor: '3000', method: 'pix' } });
    const ask = await post(`/${order.id}/cancel`).expect(409);
    expect(ask.body.code).toBe('CANCEL_NEEDS_DECISION');
    await post(`/${order.id}/cancel`, { paid: 'keep' }).expect(400);
    const cancelled = (await post(`/${order.id}/cancel`, { paid: 'refund' }).expect(200))
      .body as OrderDto;
    expect(cancelled).toMatchObject({
      lifecycle: 'cancelled',
      fulfillmentStatus: 'cancelled',
      financialStatus: 'refunded',
      paidMinor: '0',
    });
    await post(`/${order.id}/cancel`).expect(409);
    await pay(cancelled, '1').expect(409);
    await patch(cancelled, { notes: 'x' }).expect(409);

    const kept = await create({ advance: { amountMinor: '3000', method: 'pix' } });
    const result = await post(`/${kept.id}/cancel`, {
      paid: 'keep',
      reason: 'Sinal não devolvido',
    }).expect(200);
    expect(result.body).toMatchObject({
      paidMinor: '3000',
      financialStatus: 'partially_paid',
      cancellationReason: 'Sinal não devolvido',
    });
    const unpaid = await create();
    expect((await post(`/${unpaid.id}/cancel`).expect(200)).body.financialStatus).toBe('pending');
  });

  it('keeps the history of who did what', async () => {
    const order = await create();
    await pay(order, '1000').expect(201);
    const current = await read(order.id);
    await patch(current, { items: [{ ...itemsOf(current)[0]!, quantity: 4 }] }).expect(200);
    const history = await ana.get(`/api/v1/orders/${order.id}/history`).expect(200);
    expect(history.body.map((event: { action: string }) => event.action)).toEqual([
      'order.created',
      'payment.recorded',
      'order.updated',
    ]);
    expect(history.body[2]).toMatchObject({
      actorName: 'ana',
      data: {
        changed: [{ name: 'Fone', quantity: { from: 2, to: 4 } }],
        totalMinor: { from: '10000', to: '20000' },
      },
    });
  });

  it('filters, searches and pages the list, with totals per customer', async () => {
    const maria = await createResource(ana, 'customers', { name: 'Maria' });
    await create();
    await create({ customerId: maria, advance: { amountMinor: '10000', method: 'pix' } });
    await create({ draft: true });
    const cancelled = await create();
    await post(`/${cancelled.id}/cancel`).expect(200);

    const numbers = async (query: Record<string, string>) => {
      const response = await ana.get('/api/v1/orders').query(query).expect(200);
      return (response.body.items as { number: number }[]).map((order) => order.number);
    };
    expect(await numbers({})).toEqual([4, 3, 2, 1]);
    expect(await numbers({ filter: 'with_balance' })).toEqual([1]);
    expect(await numbers({ filter: 'awaiting' })).toEqual([2, 1]);
    expect(await numbers({ filter: 'draft' })).toEqual([3]);
    expect(await numbers({ filter: 'cancelled' })).toEqual([4]);
    expect(await numbers({ search: '#2' })).toEqual([2]);
    expect(await numbers({ search: 'joao' })).toEqual([4, 3, 1]);
    expect(await numbers({ search: '%' })).toEqual([]);
    expect(await numbers({ customerId: maria })).toEqual([2]);

    const page = await ana.get('/api/v1/orders').query({ limit: 3 }).expect(200);
    expect(page.body.nextCursor).toBe(2);
    expect(await numbers({ cursor: '2' })).toEqual([1]);

    const overview = await ana.get('/api/v1/orders/overview').expect(200);
    const sum = (totalMinor: string, balanceMinor = totalMinor) => ({ totalMinor, balanceMinor });
    expect(overview.body).toEqual({
      counts: {
        all: 4,
        draft: 1,
        awaiting: 2,
        ready: 0,
        with_balance: 1,
        to_receive: 0,
        done: 0,
        cancelled: 1,
      },
      amounts: {
        all: sum('40000', '30000'),
        draft: sum('10000'),
        awaiting: sum('20000', '10000'),
        ready: sum('0'),
        with_balance: sum('10000'),
        to_receive: sum('0'),
        done: sum('0'),
        cancelled: sum('10000'),
      },
      purchasedMinor: '20000',
      receivableMinor: '10000',
    });
    const ofMaria = await ana.get('/api/v1/orders/overview').query({ customerId: maria });
    expect(ofMaria.body).toMatchObject({ purchasedMinor: '10000', receivableMinor: '0' });
  });

  it('locks the currency once there is an order', async () => {
    const change = (baseCurrency: string) =>
      ana.patch('/api/v1/organizations/current').send({ name: 'Loja da Ana', baseCurrency });
    await change('USD').expect(200);
    await change('BRL').expect(200);
    await create();
    expect((await change('USD').expect(409)).body.code).toBe('CURRENCY_LOCKED');
  });

  it('lets members sell and receive', async () => {
    const member = await addMember(context, ana, 'membro@teste.dev');
    const order = await member
      .post('/api/v1/orders')
      .set('Idempotency-Key', randomUUID())
      .send(draftBody())
      .expect(201);
    await member
      .post(`/api/v1/orders/${order.body.id}/payments`)
      .set('Idempotency-Key', randomUUID())
      .send({ amountMinor: '100', method: 'pix' })
      .expect(201);
  });

  it('stores totals and statuses that match a recalculation', async () => {
    const a = await create({ advance: { amountMinor: '2000', method: 'pix' } });
    const b = await create({ discount: { type: 'percent', basisPoints: 1500 } });
    const c = await create();
    const paid = (await pay(b, '8500').expect(201)).body as OrderDto;
    await post(`/${b.id}/payments/${paid.payments[0]!.id}/refund`, { amountMinor: '500' }).expect(
      201,
    );
    await post(`/${a.id}/cancel`, { paid: 'refund' }).expect(200);
    await patch(c, { items: [{ ...itemsOf(c)[0]!, quantity: 7 }] }).expect(200);

    const orders = await context.prisma.order.findMany({
      include: { items: true, payments: true },
    });
    expect(orders).toHaveLength(3);
    for (const order of orders) {
      const subtotal = order.items.reduce((sum, line) => sum + itemSubtotal(line), 0n);
      const paidMinor = order.payments.reduce((sum, payment) => sum + payment.amountMinor, 0n);
      expect(order).toMatchObject({
        subtotalMinor: subtotal,
        totalMinor: subtotal - order.discountMinor,
        paidMinor,
        fulfillmentStatus: fulfillmentStatus(order.lifecycle, order.items),
        financialStatus: financialStatus({
          lifecycle: order.lifecycle,
          totalMinor: subtotal - order.discountMinor,
          paidMinor,
          hasRefunds: order.payments.some((payment) => payment.amountMinor < 0n),
        }),
      });
    }
  });

  it('is refused by the database when an invariant is broken', async () => {
    const order = await create();
    const where = { id: order.id };
    await expect(
      context.prisma.order.update({ where, data: { paidMinor: 10_001n } }),
    ).rejects.toThrow();
    await expect(
      context.prisma.order.update({ where, data: { totalMinor: 1n } }),
    ).rejects.toThrow();
    await expect(
      context.prisma.orderItem.update({
        where: { id: order.items[0]!.id },
        data: { allocatedQuantity: 3 },
      }),
    ).rejects.toThrow();
  });

  describe('receiving from a customer in several orders', () => {
    const receive = (body: object, key: string = randomUUID(), customer = joao) =>
      ana.post(`/api/v1/customers/${customer}/receipts`).set('Idempotency-Key', key).send(body);
    const pix = (amountMinor: string, extra: object = {}) => ({
      amountMinor,
      method: 'pix',
      ...extra,
    });
    // Três pedidos de João: 10.000, 6.000 e 4.000 de saldo.
    const threeOrders = async () => {
      const first = await create({ items: [item(fone, 2, '5000')] });
      const second = await create({ items: [item(fone, 1, '6000')] });
      const third = await create({ items: [item(relogio, 1, '4000')] });
      return { first, second, third };
    };

    it('pays the oldest order first, one payment per order', async () => {
      const { first, second, third } = await threeOrders();
      const { body } = await receive(pix('12000')).expect(201);
      expect(body).toEqual({
        amountMinor: '12000',
        payments: [
          { orderId: first.id, orderNumber: 1, amountMinor: '10000' },
          { orderId: second.id, orderNumber: 2, amountMinor: '2000' },
        ],
      });
      expect(await read(first.id)).toMatchObject({ paidMinor: '10000', financialStatus: 'paid' });
      expect(await read(second.id)).toMatchObject({
        paidMinor: '2000',
        financialStatus: 'partially_paid',
      });
      expect(await read(third.id)).toMatchObject({ paidMinor: '0', financialStatus: 'pending' });
    });

    it('records a receipt sent twice at once only once', async () => {
      const { first, second } = await threeOrders();
      const key = randomUUID();
      const [a, b] = await Promise.all([receive(pix('12000'), key), receive(pix('12000'), key)]);
      expect([a.status, b.status]).toEqual([201, 201]);
      expect(b.body).toEqual(a.body);
      expect((await read(first.id)).payments).toHaveLength(1);
      expect((await read(second.id)).paidMinor).toBe('2000');
    });

    it('accepts the split chosen by the seller', async () => {
      const { first, second, third } = await threeOrders();
      const shares = [
        { orderId: third.id, amountMinor: '4000' },
        { orderId: second.id, amountMinor: '1000' },
      ];
      await receive(pix('5000', { shares })).expect(201);
      expect((await read(third.id)).paidMinor).toBe('4000');
      expect((await read(second.id)).paidMinor).toBe('1000');
      expect((await read(first.id)).paidMinor).toBe('0');
    });

    it('refuses a value above the open balances and records nothing', async () => {
      const { first } = await threeOrders();
      await receive(pix('20001')).expect(409);
      expect((await read(first.id)).payments).toHaveLength(0);
    });

    it('refuses a split that does not add up or exceeds a balance', async () => {
      const { first, second } = await threeOrders();
      const short = [{ orderId: first.id, amountMinor: '3000' }];
      await receive(pix('5000', { shares: short })).expect(409);
      const above = [
        { orderId: second.id, amountMinor: '6001' },
        { orderId: first.id, amountMinor: '1' },
      ];
      await receive(pix('6002', { shares: above })).expect(409);
      expect((await read(second.id)).payments).toHaveLength(0);
      expect((await read(first.id)).payments).toHaveLength(0);
    });

    it('is all or nothing when one order cannot take its part', async () => {
      const { first, second } = await threeOrders();
      const shares = [
        { orderId: first.id, amountMinor: '1000' },
        { orderId: second.id, amountMinor: '6001' },
      ];
      await receive(pix('7001', { shares })).expect(409);
      expect((await read(first.id)).payments).toHaveLength(0);
    });

    it('does not take orders of another customer, drafts or cancelled orders', async () => {
      const { first } = await threeOrders();
      const maria = await createResource(ana, 'customers', { name: 'Maria' });
      const hers = await create({ customerId: maria, items: [item(fone, 1, '9000')] });
      const draft = await create({ draft: true });
      const foreign = [{ orderId: hers.id, amountMinor: '100' }];
      await receive(pix('100', { shares: foreign })).expect(409);
      await receive(pix('100', { shares: [{ orderId: draft.id, amountMinor: '100' }] })).expect(
        409,
      );
      await receive(pix('100'), randomUUID(), maria).expect(201);
      expect((await read(first.id)).paidMinor).toBe('0');
      expect((await read(hers.id)).paidMinor).toBe('100');
    });

    it('does not duplicate when the same request is repeated', async () => {
      const { first, second } = await threeOrders();
      const key = randomUUID();
      const once = await receive(pix('12000'), key).expect(201);
      const again = await receive(pix('12000'), key).expect(201);
      expect(again.body).toEqual(once.body);
      expect((await read(first.id)).payments).toHaveLength(1);
      expect((await read(second.id)).payments).toHaveLength(1);
      await receive(pix('500'), key).expect(409);
    });

    it('refuses a payment method the store does not accept', async () => {
      await threeOrders();
      await ana
        .patch('/api/v1/organizations/current')
        .send({ paymentMethods: ['pix'] })
        .expect(200);
      await receive({ amountMinor: '100', method: 'cash' }).expect(400);
    });

    it('needs permission to register payments', async () => {
      await threeOrders();
      const caio = await addMember(context, ana, 'caio@teste.dev', 'buyer');
      await caio
        .post(`/api/v1/customers/${joao}/receipts`)
        .set('Idempotency-Key', randomUUID())
        .send(pix('100'))
        .expect(403);
    });

    it('answers 404 for a customer that does not exist', async () => {
      await receive(pix('100'), randomUUID(), randomUUID()).expect(404);
    });
  });
});
