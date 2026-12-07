import { randomUUID } from 'node:crypto';
import type {
  OrderDto,
  PaymentLinkDto,
  PaymentProvidersDto,
  PublicPaymentPageDto,
} from '@ordely/contracts';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  APP_URL,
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

/** Uma imagem PNG de 1 pixel. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

describe.skipIf(!databaseUrl)('payment links (E11)', () => {
  let context: TestApp;
  let ana: Client;
  let order: OrderDto;

  beforeAll(async () => {
    context = await createTestApp({
      MERCADOPAGO_CLIENT_ID: 'app-ordely',
      MERCADOPAGO_CLIENT_SECRET: 'segredo-do-app',
    });
  });
  beforeEach(async () => {
    await resetDatabase(context.prisma);
    context.mercadoPago.preferences.length = 0;
    context.mercadoPago.payments.clear();
    context.infinitePay.links.length = 0;
    context.infinitePay.paid.clear();
    ana = await signUp(context, 'ana@teste.dev');
    await createOrganization(ana, 'Loja da Ana');
    order = await newOrder(ana, '5000');
  });
  afterAll(() => context.app.close());

  async function newOrder(client: Client, unitPriceMinor: string) {
    const customerId = await createResource(client, 'customers', { name: 'João Silva' });
    const productId = await createResource(client, 'products', { name: 'Fone' });
    const response = await client
      .post('/api/v1/orders')
      .set('Idempotency-Key', randomUUID())
      .send({ customerId, items: [{ productId, quantity: 2, unitPriceMinor }] })
      .expect(201);
    return response.body as OrderDto;
  }
  const connectInfinitePay = (client: Client = ana) =>
    client.put('/api/v1/payment-providers/infinitepay').send({ handle: '$lojadaana' });
  const createLink = async (client: Client = ana, of: OrderDto = order, body: object = {}) =>
    (
      (await client.post(`/api/v1/orders/${of.id}/payment-link`).send(body).expect(201)).body as {
        link: PaymentLinkDto;
      }
    ).link;
  const tokenOf = (link: PaymentLinkDto) => link.url.split('/p/')[1]!;
  /** O cliente da loja: sem sessão, na página do web. */
  const visitor = () => request(context.app.getHttpServer());
  const page = async (token: string) =>
    (await visitor().get(`/api/v1/public/payment-links/${token}`).expect(200))
      .body as PublicPaymentPageDto;
  const checkout = (token: string) =>
    visitor().post(`/api/v1/public/payment-links/${token}/checkout`).set('Origin', APP_URL);
  const read = async (of: OrderDto = order) =>
    (await ana.get(`/api/v1/orders/${of.id}`).expect(200)).body as OrderDto;
  /** O servidor do provedor: sem cookie e sem origem de navegador. */
  const notice = (path: string, body: object) =>
    visitor().post(`/api/v1/webhooks/${path}`).send(body).expect(200);

  it('only the owner connects where the money goes', async () => {
    const seller = await addMember(context, ana, 'beto@teste.dev', 'seller');
    const manager = await addMember(context, ana, 'caio@teste.dev', 'manager');
    await connectInfinitePay(seller).expect(403);
    await connectInfinitePay(manager).expect(403);
    await ana
      .put('/api/v1/payment-providers/infinitepay')
      .send({ handle: 'com espaço' })
      .expect(400);
    const view = (await connectInfinitePay().expect(200)).body as PaymentProvidersDto;
    expect(view).toEqual({
      active: 'infinitepay',
      mercadopago: { available: true, connected: false, account: null },
      infinitepay: { connected: true, handle: 'lojadaana' },
      ton: { connected: false },
    });
  });

  it('needs a connected account and a confirmed order with a balance', async () => {
    await ana.post(`/api/v1/orders/${order.id}/payment-link`).send({}).expect(409);
    await connectInfinitePay().expect(200);
    await ana
      .post(`/api/v1/orders/${order.id}/payment-link`)
      .send({ amountMinor: '10001' })
      .expect(400);
    const link = await createLink();
    expect(link).toMatchObject({
      provider: 'infinitepay',
      amountMinor: null,
      createdByName: 'ana',
    });
    expect(link.url).toMatch(new RegExp(`^${APP_URL}/p/[a-km-zA-HJ-NP-Z2-9]{12}$`));
    // O mesmo endereço volta na consulta; um link novo troca o anterior.
    const again = (await ana.get(`/api/v1/orders/${order.id}/payment-link`).expect(200)).body;
    expect(again.link.url).toBe(link.url);
    const replaced = await createLink(ana, order, { amountMinor: '3000' });
    expect((await page(tokenOf(link))).refusal).toBe('revoked');
    expect(await page(tokenOf(replaced))).toMatchObject({ amountMinor: '3000', refusal: null });
  });

  it('shows the customer only this order, without cost or profit', async () => {
    await connectInfinitePay().expect(200);
    const view = await page(tokenOf(await createLink()));
    expect(view).toEqual({
      store: { name: 'Loja da Ana', phone: null, email: null, address: null, logoUrl: null },
      order: {
        number: order.number,
        customerFirstName: 'João',
        currency: 'BRL',
        confirmedAt: expect.any(String),
        expectedDate: order.expectedDate,
        fulfillmentStatus: order.fulfillmentStatus,
        items: [
          {
            name: 'Fone',
            quantity: 2,
            unitPriceMinor: '5000',
            totalMinor: '10000',
            photoUrl: null,
          },
        ],
        payments: [],
        subtotalMinor: '10000',
        discountMinor: '0',
        feeMinor: '0',
        totalMinor: '10000',
        paidMinor: '0',
        balanceMinor: '10000',
      },
      usdRate: null,
      amountMinor: '10000',
      provider: 'infinitepay',
      refusal: null,
    });
    await visitor().get('/api/v1/public/payment-links/nao-existe-este-token-aqui').expect(404);
    await ana.put('/api/v1/currency-rates').send({ currency: 'USD', rate: '5' }).expect(200);
    expect((await page(tokenOf(await createLink()))).usdRate).toBe('5');
  });

  it('serves the photo of each item by its position, and nothing else', async () => {
    await connectInfinitePay().expect(200);
    const token = tokenOf(await createLink());
    const photo = (index: string) =>
      visitor().get(`/api/v1/public/payment-links/${token}/items/${index}/photo`);
    // Sem foto cadastrada, a rota da foto do item não acha nada.
    await photo('0').expect(404);
    await ana
      .put(`/api/v1/products/${order.items[0]!.productId}/photo`)
      .set('Content-Type', 'image/png')
      .send(PNG)
      .expect(200);
    const served = await photo('0').expect(200);
    expect(served.headers['content-type']).toBe('image/png');
    expect(Buffer.compare(served.body as Buffer, PNG)).toBe(0);
    expect((await page(token)).order.items[0]!.photoUrl).toBe(
      `/api/v1/public/payment-links/${token}/items/0/photo`,
    );
    // Posição que não existe ou que não é número: 404, sem tocar no banco de outra loja.
    for (const index of ['1', 'd', '-1', '1e2', '0001']) await photo(index).expect(404);
  });

  it('settles an InfinitePay payment once, only after payment_check confirms it', async () => {
    await connectInfinitePay().expect(200);
    const token = tokenOf(await createLink());
    const first = (await checkout(token).expect(201)).body as { url: string };
    // Clicar de novo com o mesmo valor reaproveita a mesma cobrança.
    expect((await checkout(token).expect(201)).body).toEqual(first);
    expect(context.infinitePay.links).toHaveLength(1);
    const [{ reference, amountMinor, webhookUrl }] = context.infinitePay.links as [
      (typeof context.infinitePay.links)[number],
    ];
    expect(amountMinor).toBe(10000n);
    expect(webhookUrl).toBe(`${APP_URL}/api/v1/webhooks/infinitepay/${reference}`);

    // Um aviso que o payment_check não confirma (forjado) não muda nada.
    const body = { transaction_nsu: 'nsu-1', invoice_slug: 'slug-1', paid_amount: 10000 };
    await notice(`infinitepay/${reference}`, body);
    expect((await read()).paidMinor).toBe('0');

    context.infinitePay.paid.set(`lojadaana:${reference}:nsu-1:slug-1`, {
      paid: true,
      amountMinor: 10000n,
      captureMethod: 'pix',
    });
    await notice(`infinitepay/${reference}`, body);
    await notice(`infinitepay/${reference}`, body);
    const paid = await read();
    expect(paid).toMatchObject({ paidMinor: '10000', financialStatus: 'paid' });
    expect(paid.payments).toEqual([
      expect.objectContaining({
        amountMinor: '10000',
        method: 'pix',
        notes: 'Pago pelo link (InfinitePay)',
        // O NSU da InfinitePay acha o pagamento no painel dela.
        transactionId: 'nsu-1',
      }),
    ]);
    // Quitado, o link não leva mais ao provedor.
    expect((await page(token)).refusal).toBe('paid');
    await checkout(token).expect(409);
  });

  it('warns the store about money that did not fit the order until someone resolves it', async () => {
    await connectInfinitePay().expect(200);
    const seller = await addMember(context, ana, 'beto@teste.dev', 'seller');
    const token = tokenOf(await createLink());
    await checkout(token).expect(201);
    const [{ reference }] = context.infinitePay.links as [
      (typeof context.infinitePay.links)[number],
    ];
    // O cliente pagou por fora antes de o aviso do link chegar: o pedido já está quitado.
    await ana
      .post(`/api/v1/orders/${order.id}/payments`)
      .set('Idempotency-Key', randomUUID())
      .send({ amountMinor: '10000', method: 'pix' })
      .expect(201);
    context.infinitePay.paid.set(`lojadaana:${reference}:nsu-9:slug-9`, {
      paid: true,
      amountMinor: 10000n,
      captureMethod: 'pix',
    });
    context.mailer.sent.length = 0;
    const body = { transaction_nsu: 'nsu-9', invoice_slug: 'slug-9' };
    // O provedor repete o aviso: um aviso só, um e-mail só.
    await notice(`infinitepay/${reference}`, body);
    await notice(`infinitepay/${reference}`, body);

    const warned = await read();
    expect(warned.paidMinor).toBe('10000');
    expect(warned.payments).toHaveLength(1);
    expect(warned.unappliedPayments).toEqual([
      {
        provider: 'infinitepay',
        providerPaymentId: 'nsu-9',
        amountMinor: '10000',
        occurredAt: expect.any(String),
      },
    ]);
    expect(context.mailer.sent.map((email) => [email.to, email.subject])).toEqual([
      ['ana@teste.dev', `Pagamento pelo link não entrou no pedido #${order.number}`],
    ]);
    expect(context.mailer.sent[0]!.text).toContain(`/pedidos/${order.id}`);

    const resolve = (client: Client, providerPaymentId = 'nsu-9') =>
      client
        .post(`/api/v1/orders/${order.id}/unapplied-payments/resolve`)
        .send({ provider: 'infinitepay', providerPaymentId });
    await resolve(ana, 'outro').expect(404);
    const resolved = (await resolve(seller).expect(200)).body as OrderDto;
    expect(resolved.unappliedPayments).toEqual([]);
    await resolve(ana).expect(404);
    // Um aviso atrasado do mesmo pagamento não reabre o que já foi resolvido.
    await notice(`infinitepay/${reference}`, body);
    expect((await read()).unappliedPayments).toEqual([]);
    const history = (await ana.get(`/api/v1/orders/${order.id}/history`).expect(200)).body as {
      action: string;
      actorName: string | null;
    }[];
    expect(
      history
        .filter((event) => event.action.startsWith('payment_link.unapplied'))
        .map((e) => e.action),
    ).toEqual(['payment_link.unapplied', 'payment_link.unapplied_resolved']);
  });

  it('limits payment attempts from the same address', async () => {
    await connectInfinitePay().expect(200);
    const token = tokenOf(await createLink());
    for (let i = 0; i < 10; i += 1) await checkout(token).expect(201);
    expect((await checkout(token).expect(429)).body.code).toBe('TOO_MANY_REQUESTS');
    // Outro aparelho segue pagando; a página continua abrindo.
    await checkout(token).set('X-Forwarded-For', '203.0.113.50').expect(201);
    await page(token);
  });

  it('ignores notices for unknown checkouts', async () => {
    await notice(`infinitepay/${randomUUID()}`, { transaction_nsu: 'x', invoice_slug: 'y' });
    await notice('infinitepay/nao-e-um-id', {});
    await notice(`mercadopago/${randomUUID()}`, { type: 'payment', data: { id: '1' } });
  });

  it('connects Mercado Pago through a signed state and settles payments and refunds', async () => {
    const { url } = (
      await ana.post('/api/v1/payment-providers/mercadopago/authorization').expect(201)
    ).body as { url: string };
    const state = new URL(url).searchParams.get('state')!;
    const callback = (query: string) =>
      visitor().get(`/api/v1/payment-providers/mercadopago/callback?${query}`).expect(302);
    expect((await callback(`code=codigo-bom&state=${state}x`)).headers.location).toBe(
      `${APP_URL}/configuracoes?mercadopago=erro`,
    );
    expect((await callback(`code=codigo-bom&state=${state}`)).headers.location).toBe(
      `${APP_URL}/configuracoes?mercadopago=conectado`,
    );
    const view = (await ana.get('/api/v1/payment-providers').expect(200)).body;
    expect(view).toMatchObject({
      active: 'mercadopago',
      mercadopago: { connected: true, account: '123456' },
    });

    const token = tokenOf(await createLink(ana, order, { amountMinor: '4000' }));
    await checkout(token).expect(201);
    const [preference] = context.mercadoPago.preferences;
    expect(preference).toMatchObject({ accessToken: 'APP_USR-loja', amountMinor: 4000n });
    const reference = preference!.reference;
    const payment = {
      id: '987',
      status: 'approved',
      transactionAmount: 40,
      refundedAmount: 0,
      currency: 'BRL',
      externalReference: reference,
      paymentTypeId: 'credit_card',
      paymentMethodId: 'visa',
      approvedAt: '2026-12-04T15:00:00.000Z',
    };
    // Um pagamento de outra cobrança não serve para esta.
    context.mercadoPago.payments.set('555', { ...payment, id: '555', externalReference: 'outra' });
    await notice(`mercadopago/${reference}`, { type: 'payment', data: { id: '555' } });
    expect((await read()).paidMinor).toBe('0');

    context.mercadoPago.payments.set('987', payment);
    await notice(`mercadopago/${reference}`, { type: 'payment', data: { id: '987' } });
    await notice(`mercadopago/${reference}?data.id=987&type=payment`, {});
    expect(await read()).toMatchObject({ paidMinor: '4000', financialStatus: 'partially_paid' });

    context.mercadoPago.payments.set('987', { ...payment, status: 'refunded', refundedAmount: 40 });
    await notice(`mercadopago/${reference}`, { type: 'payment', data: { id: '987' } });
    await notice(`mercadopago/${reference}`, { type: 'payment', data: { id: '987' } });
    const refunded = await read();
    expect(refunded.paidMinor).toBe('0');
    expect(refunded.payments.map((item) => item.amountMinor).sort()).toEqual(['-4000', '4000']);
  });

  it('renews the Mercado Pago token once, even with two payments at once', async () => {
    const { url } = (
      await ana.post('/api/v1/payment-providers/mercadopago/authorization').expect(201)
    ).body as { url: string };
    const state = new URL(url).searchParams.get('state')!;
    await visitor()
      .get(`/api/v1/payment-providers/mercadopago/callback?code=codigo-bom&state=${state}`)
      .expect(302);
    const expiring = () =>
      context.prisma.paymentConnection.updateMany({
        data: { expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
      });
    await expiring();
    const token = tokenOf(await createLink(ana, order, { amountMinor: '4000' }));
    const [a, b] = await Promise.all([
      checkout(token),
      checkout(token).set('X-Forwarded-For', '203.0.113.60'),
    ]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(context.mercadoPago.refreshes).toEqual(['TG-renova']);
    expect(context.mercadoPago.preferences.at(-1)!.accessToken).toBe('APP_USR-renovado-1');

    // Sem conseguir renovar, o token atual ainda vale até vencer.
    await expiring();
    context.mercadoPago.refreshFailing = true;
    const later = tokenOf(await createLink(ana, order, { amountMinor: '3000' }));
    await checkout(later).set('X-Forwarded-For', '203.0.113.61').expect(201);
    expect(context.mercadoPago.preferences.at(-1)!.accessToken).toBe('APP_USR-renovado-1');
    context.mercadoPago.refreshFailing = false;
  });

  it('takes a pasted Ton link, sends the customer there and waits for a manual payment', async () => {
    const view = (await ana.put('/api/v1/payment-providers/ton').expect(200)).body;
    expect(view).toMatchObject({ active: 'ton', ton: { connected: true } });
    const path = `/api/v1/orders/${order.id}/payment-link`;
    expect((await ana.get(path).expect(200)).body).toEqual({ link: null, provider: 'ton' });
    await ana.post(path).send({}).expect(400);
    await ana.post(path).send({ externalUrl: 'https://exemplo.com/pagar' }).expect(400);

    const externalUrl = 'https://link.ton.com.br/abc123';
    const link = await createLink(ana, order, { externalUrl });
    // O valor do link colado é o saldo de quando foi criado.
    expect(link).toMatchObject({ provider: 'ton', amountMinor: '10000' });
    const token = tokenOf(link);
    expect(await page(token)).toMatchObject({ provider: 'ton', refusal: null });
    expect((await checkout(token).expect(201)).body).toEqual({ url: externalUrl });
    expect((await read()).paidMinor).toBe('0');

    // Entrou parte por outro meio: o link do Ton cobraria mais que o saldo.
    await ana
      .post(`/api/v1/orders/${order.id}/payments`)
      .set('Idempotency-Key', randomUUID())
      .send({ amountMinor: '1000', method: 'pix', paidAt: new Date().toISOString() })
      .expect(201);
    expect((await page(token)).refusal).toBe('outdated');
    await checkout(token).expect(409);

    await ana.delete('/api/v1/payment-providers/ton').expect(200);
    const fresh = await createLink(ana, order, { externalUrl }).catch(() => null);
    expect(fresh).toBeNull();
  });

  it('keeps one store’s link away from another store', async () => {
    await connectInfinitePay().expect(200);
    const beto = await signUp(context, 'beto@teste.dev');
    await createOrganization(beto, 'Loja do Beto');
    await beto.get(`/api/v1/orders/${order.id}/payment-link`).expect(404);
    await beto.post(`/api/v1/orders/${order.id}/payment-link`).send({}).expect(404);
    const link = await createLink();
    await beto.delete(`/api/v1/orders/${order.id}/payment-link`).expect(404);
    expect((await page(tokenOf(link))).refusal).toBeNull();
  });
});
