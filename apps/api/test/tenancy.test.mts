import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { entitlements } from '@ordely/domain';
import { stateOf } from '../src/modules/identity/subscription-access.js';
import { TenantContext } from '../src/infrastructure/tenant-context.js';
import { TENANT_PRISMA, type TenantPrisma } from '../src/infrastructure/tenant-prisma.js';
import {
  type Client,
  type TestApp,
  addMember,
  createClient,
  createOrganization,
  createResource,
  createTestApp,
  databaseUrl,
  invite,
  membershipIdOf,
  resetDatabase,
  signUp,
} from './support/app.js';
import { discoverRoutes, label } from './support/routes.js';

const routes = databaseUrl ? await discoverRoutes() : [];
const fill = (path: string, ids: Record<string, string>) =>
  path.replace(/:(\w+)/g, (_, name: string) => {
    const id = ids[name];
    // Rota nova com parâmetro: ensine a suíte a criar o recurso da outra organização.
    if (!id) throw new Error(`Add a foreign resource for the ":${name}" parameter`);
    return id;
  });

// Corpo válido para cada escrita com parâmetro, para a recusa vir do isolamento e não da validação.
const bodies: Record<string, object> = {
  'PATCH /api/v1/members/:membershipId': { role: 'seller' },
  'PATCH /api/v1/customers/:customerId': { name: 'Invadido' },
  'PATCH /api/v1/products/:productId': { name: 'Invadido' },
  'PATCH /api/v1/categories/:categoryId': { name: 'Invadida' },
  'PATCH /api/v1/orders/:orderId': { notes: 'Invadido' },
  'POST /api/v1/orders/:orderId/notes': { text: 'Invadido' },
  'POST /api/v1/orders/:orderId/payments': { amountMinor: '100', method: 'pix' },
  'POST /api/v1/customers/:customerId/receipts': { amountMinor: '100', method: 'pix' },
  'POST /api/v1/orders/:orderId/payments/:paymentId/refund': { amountMinor: '100' },
  'POST /api/v1/orders/:orderId/unapplied-payments/resolve': {
    provider: 'mercadopago',
    providerPaymentId: '1',
  },
  'POST /api/v1/orders/:orderId/items/:itemId/release': { quantity: 1 },
  'POST /api/v1/orders/:orderId/returns': {
    items: [{ itemId: '00000000-0000-7000-8000-000000000000', quantity: 1 }],
    refundMinor: '0',
  },
  'POST /api/v1/purchase-cycles/:cycleId/orders': {
    orderIds: ['019a0000-0000-7000-8000-000000000000'],
  },
  'PATCH /api/v1/purchase-cycles/:cycleId/products/:productId': { unavailable: true },
  'POST /api/v1/purchase-cycles/:cycleId/purchases': {
    productId: '019a0000-0000-7000-8000-000000000000',
    quantity: 1,
    unitCost: { amountMinor: '1', currency: 'BRL' },
  },
  'POST /api/v1/purchase-cycles/:cycleId/purchases/batch': {
    purchases: [
      {
        productId: '019a0000-0000-7000-8000-000000000000',
        quantity: 1,
        unitCost: { amountMinor: '1', currency: 'BRL' },
      },
    ],
  },
  'POST /api/v1/purchase-cycles/:cycleId/exchanges': {
    paidMinor: '1',
    usdMinor: '1',
    exchangedOn: '2026-12-12',
  },
  'PATCH /api/v1/purchases/:purchaseId': { quantity: 1 },
  'POST /api/v1/leftovers/:productId/write-off': { quantity: 1, reason: 'Invasão' },
};

// Rotas em que o parâmetro é a própria credencial (o link do cliente, o aviso do provedor): não
// há loja a esconder, e a organização vem do que o servidor guardou. O isolamento delas está em
// payment-links.test.mts.
const capabilityRoutes = new Set([
  'GET /api/v1/public/payment-links/:token',
  'GET /api/v1/public/payment-links/:token/logo',
  'GET /api/v1/public/payment-links/:token/items/:index/photo',
  'POST /api/v1/public/payment-links/:token/checkout',
  'POST /api/v1/webhooks/mercadopago/:checkoutId',
  'POST /api/v1/webhooks/infinitepay/:checkoutId',
]);

// Listas com busca percorrem um caminho próprio (SQL cru): precisam de um termo do outro lado.
const searches: Record<string, object> = {
  '/api/v1/customers': { search: 'Cliente do Beto' },
  '/api/v1/products': { search: 'Produto do Beto' },
  '/api/v1/orders': { search: 'Cliente do Beto' },
};

describe.skipIf(!databaseUrl)('tenant isolation', () => {
  let context: TestApp;
  let ana: Client;
  let foreignIds: Record<string, string>;
  let foreignValues: string[];
  let anaOrganization: string;
  let betoOrganization: string;

  beforeAll(async () => {
    context = await createTestApp();
    await resetDatabase(context.prisma);
    ana = await signUp(context, 'ana@teste.dev');
    anaOrganization = await createOrganization(ana, 'Loja da Ana');
    await addMember(context, ana, 'membro-da-ana@teste.dev');

    const beto = await signUp(context, 'beto@teste.dev');
    betoOrganization = await createOrganization(beto, 'Loja do Beto');
    await addMember(context, beto, 'membro-do-beto@teste.dev');
    const pending = await invite(context, beto, 'convidado-do-beto@teste.dev');
    const categoryId = await createResource(beto, 'categories', { name: 'Categoria do Beto' });
    const customerId = await createResource(beto, 'customers', {
      name: 'Cliente do Beto',
      phone: '45999887766',
    });
    const productId = await createResource(beto, 'products', {
      name: 'Produto do Beto',
      categoryId,
    });
    const order = await beto
      .post('/api/v1/orders')
      .set('Idempotency-Key', 'pedido-do-beto-0001')
      .send({
        customerId,
        items: [{ productId, quantity: 1, unitPriceMinor: '9999' }],
        notes: 'Anotação do Beto',
        advance: { amountMinor: '5000', method: 'pix' },
      })
      .expect(201);
    foreignIds = {
      membershipId: await membershipIdOf(beto, 'membro-do-beto@teste.dev'),
      invitationId: pending.id,
      categoryId,
      customerId,
      productId,
      orderId: order.body.id as string,
      paymentId: order.body.payments[0].id as string,
      itemId: order.body.items[0].id as string,
      // A Ana não tem fichas: o número 1 só existe na loja do Beto.
      number: '1',
    };
    // Lista, compra (com sobra) e entrega do outro lado.
    const send = (path: string, body: object) =>
      beto.post(`/api/v1/${path}`).set('Idempotency-Key', randomUUID()).send(body).expect(201);
    const cycle = await send('purchase-cycles', { name: 'Lista do Beto', startsOn: '2026-12-12' });
    const bought = await send(`purchase-cycles/${cycle.body.id}/purchases`, {
      productId,
      quantity: 3,
      unitCost: { amountMinor: '4321', currency: 'BRL' },
    });
    const delivered = await send(`orders/${foreignIds['orderId']}/deliveries`, {});
    const spent = await send('expenses', {
      cycleId: cycle.body.id,
      description: 'Frete do Beto',
      amount: { amountMinor: '8765', currency: 'BRL' },
      incurredOn: '2026-12-12',
    });
    await send('expenses', {
      description: 'Aluguel do Beto',
      amount: { amountMinor: '6543', currency: 'BRL' },
      incurredOn: '2026-12-12',
    });
    const exchanged = await send(`purchase-cycles/${cycle.body.id}/exchanges`, {
      paidMinor: '540000',
      usdMinor: '100000',
      exchangedOn: '2026-12-12',
    });
    await beto.put('/api/v1/currency-rates').send({ currency: 'USD', rate: '7.7777' }).expect(200);
    const apiKey = await beto.post('/api/v1/api-keys').send({ name: 'Chave do Beto' }).expect(201);
    Object.assign(foreignIds, {
      organizationId: betoOrganization,
      // Lançamento do caixa da plataforma: ninguém de loja alcança.
      entryId: '018f0000-0000-7000-8000-000000000000',
      keyId: apiKey.body.id as string,
      expenseId: spent.body.id as string,
      exchangeId: exchanged.body.id as string,
      cycleId: cycle.body.id as string,
      purchaseId: bought.body.id as string,
      deliveryId: delivered.body.deliveries[0].id as string,
    });
    foreignValues = [
      betoOrganization,
      'Loja do Beto',
      'beto@teste.dev',
      'membro-do-beto@teste.dev',
      'convidado-do-beto@teste.dev',
      'Cliente do Beto',
      'Produto do Beto',
      'Categoria do Beto',
      'Anotação do Beto',
      'Lista do Beto',
      'Frete do Beto',
      'Aluguel do Beto',
      'Chave do Beto',
      apiKey.body.key as string,
      '7.7777',
      '4321',
      '+5545999887766',
      // O número de ficha se repete entre lojas: procurá-lo nas respostas não diz nada.
      ...Object.entries(foreignIds)
        .filter(([name]) => name !== 'number')
        .map(([, value]) => value),
    ];
  });
  afterAll(() => context.app.close());

  it('discovers the application routes', () => {
    expect(routes.length).toBeGreaterThanOrEqual(14);
  });

  it.each(routes.filter((route) => !route.isPublic))(
    'rejects anonymous requests: $method $path',
    async (route) => {
      const response = await createClient(context)[route.method](fill(route.path, foreignIds));
      expect(response.status).toBe(401);
    },
  );

  it.each(
    routes.filter((route) => route.path.includes(':') && !capabilityRoutes.has(label(route))),
  )(
    'hides another organization’s resource: $method $path',
    async (route) => {
      const response = await ana[route.method](fill(route.path, foreignIds))
        // Com os cabeçalhos exigidos, a recusa vem do isolamento e não da validação.
        .set('Idempotency-Key', 'tentativa-da-ana-0001')
        .set('If-Match', new Date().toISOString())
        .send(bodies[label(route)] ?? {});
      expect(response.status).toBe(404);
    },
  );

  it.each(routes.filter((route) => !route.path.includes(':') && route.method === 'get'))(
    'never returns another organization’s data: $method $path',
    async (route) => {
      const queries = [
        {},
        searches[route.path] ?? {},
        { phone: '45999887766' },
        { customerId: foreignIds['customerId']! },
      ];
      for (const query of queries) {
        const response = await ana
          .get(route.path)
          .query({ ...query, organizationId: betoOrganization });
        const body = JSON.stringify(response.body);
        for (const value of foreignValues) expect(body).not.toContain(value);
      }
    },
  );

  it('cannot attach a product to another organization’s category', async () => {
    const response = await ana
      .post('/api/v1/products')
      .send({ name: 'Meu produto', categoryId: foreignIds['categoryId'] });
    expect(response.status).toBe(400);
    await expect(
      context.prisma.product.create({
        data: {
          organizationId: anaOrganization,
          categoryId: foreignIds['categoryId']!,
          name: 'Direto no banco',
          searchName: 'direto no banco',
          sku: 'X1',
        },
      }),
    ).rejects.toThrow();
  });

  it('cannot sell to another organization’s customer or sell its product', async () => {
    const own = {
      customerId: await createResource(ana, 'customers', { name: 'Cliente da Ana' }),
      productId: await createResource(ana, 'products', { name: 'Produto da Ana' }),
    };
    for (const foreign of ['customerId', 'productId'] as const) {
      const ids = { ...own, [foreign]: foreignIds[foreign]! };
      await ana
        .post('/api/v1/orders')
        .send({
          customerId: ids.customerId,
          items: [{ productId: ids.productId, quantity: 1, unitPriceMinor: '1' }],
        })
        .expect(400);
    }
    const overview = await ana.get('/api/v1/orders/overview').expect(200);
    expect(overview.body).toMatchObject({ counts: { all: 0 }, purchasedMinor: '0' });
  });

  it('cannot move units out of or into another organization’s order', async () => {
    const own = await createResource(ana, 'customers', { name: 'Compradora' });
    const productId = await createResource(ana, 'products', { name: 'Item próprio' });
    const order = await ana
      .post('/api/v1/orders')
      .send({ customerId: own, items: [{ productId, quantity: 1, unitPriceMinor: '1' }] })
      .expect(201);
    const mine = order.body.items[0].id as string;
    const theirs = foreignIds['itemId']!;
    for (const [fromItemId, toItemId] of [
      [theirs, mine],
      [mine, theirs],
    ]) {
      await ana
        .post('/api/v1/allocations/move')
        .send({ fromItemId, toItemId, quantity: 1 })
        .expect(404);
    }
  });

  it('cannot switch into an organization without membership', async () => {
    await ana
      .post('/api/v1/session/organization')
      .send({ organizationId: betoOrganization })
      .expect(404);
    expect((await ana.get('/api/v1/organizations/current')).body.id).toBe(anaOrganization);
  });

  it('ignores an organization sent by the client', async () => {
    await ana
      .patch('/api/v1/organizations/current')
      .query({ organizationId: betoOrganization })
      .set('X-Organization-Id', betoOrganization)
      .send({
        id: betoOrganization,
        organizationId: betoOrganization,
        name: 'Nova',
        baseCurrency: 'BRL',
      })
      .expect(200);
    const names = await context.prisma.organization.findMany({ select: { name: true } });
    expect(names.map((o) => o.name).sort()).toEqual(['Loja do Beto', 'Nova']);
  });

  it('scopes the tenant database client in every operation', async () => {
    const tenant = context.app.get(TenantContext);
    const prisma = context.app.get<TenantPrisma>(TENANT_PRISMA);
    const foreign = { id: foreignIds['membershipId']! };
    await tenant.run(async () => {
      tenant.set({
        organizationId: anaOrganization,
        userId: anaOrganization,
        role: 'owner',
        access: entitlements(stateOf(null), new Date()),
      });
      expect(await prisma.membership.findUnique({ where: foreign })).toBeNull();
      expect(await prisma.membership.count({ where: { organizationId: betoOrganization } })).toBe(
        2,
      );
      expect(await prisma.organization.findMany()).toHaveLength(1);
      await expect(
        prisma.membership.update({ where: foreign, data: { role: 'owner' } }),
      ).rejects.toThrow();
      expect((await prisma.membership.deleteMany({ where: foreign })).count).toBe(0);
    });
  });

  it('refuses tenant queries outside a request', async () => {
    const prisma = context.app.get<TenantPrisma>(TENANT_PRISMA);
    await expect(async () => prisma.membership.findMany()).rejects.toThrow('No tenant in context');
  });
});
