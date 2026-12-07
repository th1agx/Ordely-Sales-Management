import { randomUUID } from 'node:crypto';
import {
  adminAuditSchema,
  adminFinanceSchema,
  adminOverviewSchema,
  adminPlansSchema,
  adminStoreDetailSchema,
  adminStoreListSchema,
  adminTechnicalSchema,
  adminUserListSchema,
  subscriptionSchema,
} from '@ordely/contracts';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type Client,
  type TestApp,
  addMember,
  createOrganization,
  createResource,
  createTestApp,
  databaseUrl,
  enableSecondFactor,
  resetDatabase,
  signUp,
} from './support/app.js';
import { discardExpired } from '../src/infrastructure/request-metrics.js';

const ADMIN = 'admin@ordely.test';
const SOME_ID = randomUUID();

const ROUTES: [method: 'get' | 'post' | 'put' | 'delete', path: string][] = [
  ['get', 'overview'],
  ['get', 'organizations'],
  ['get', `organizations/${SOME_ID}`],
  ['post', `organizations/${SOME_ID}/contacts`],
  ['get', 'users'],
  ['get', 'technical'],
  ['get', 'audit'],
  ['get', 'finance'],
  ['post', 'finance/entries'],
  ['delete', `finance/entries/${SOME_ID}`],
  ['get', 'plans'],
  ['put', 'plans'],
];

describe.skipIf(!databaseUrl)('platform console', () => {
  let context: TestApp;
  let ana: Client;
  let admin: Client;
  let organizationId: string;

  beforeAll(async () => {
    process.env['PLATFORM_ADMIN_EMAILS'] = ADMIN;
    context = await createTestApp();
  });
  afterAll(async () => {
    await context.app.close();
  });
  beforeEach(async () => {
    await resetDatabase(context.prisma);
    ana = await signUp(context, 'ana@teste.dev');
    organizationId = await createOrganization(ana, 'Loja da Ana');
    admin = await signUp(context, ADMIN);
  });

  const call = (client: Client, [method, path]: (typeof ROUTES)[number]) =>
    client[method](`/api/v1/admin/${path}`).send({});

  it('hides every route from anonymous people and from every store profile', async () => {
    const people = [
      ana,
      await addMember(context, ana, 'gerente@teste.dev', 'manager'),
      await addMember(context, ana, 'vendedor@teste.dev', 'seller'),
      await addMember(context, ana, 'comprador@teste.dev', 'buyer'),
    ];
    for (const route of ROUTES) {
      const [method, path] = route;
      await request(context.app.getHttpServer())
        [method](`/api/v1/admin/${path}`)
        .set('Origin', 'http://localhost:3000')
        .expect(401);
      for (const person of people) await call(person, route).expect(404);
    }
  });

  it('asks the administrator for the second factor on every route', async () => {
    for (const route of ROUTES) {
      const refused = await call(admin, route).expect(403);
      expect(refused.body).toMatchObject({ code: 'ADMIN_MFA_REQUIRED' });
    }
  });

  describe('with the second factor', () => {
    beforeEach(async () => {
      await enableSecondFactor(admin);
    });

    const read = async <T,>(path: string, schema: { parse: (value: unknown) => T }) =>
      schema.parse((await admin.get(`/api/v1/admin/${path}`).expect(200)).body);

    it('shows usage counts per store and nothing about what it sells', async () => {
      const customerId = await createResource(ana, 'customers', { name: 'Cliente Secreto' });
      const productId = await createResource(ana, 'products', { name: 'Produto Secreto' });
      await createResource(ana, 'orders', {
        customerId,
        items: [{ productId, quantity: 1, unitPriceMinor: '987654' }],
        confirm: true,
      });
      const body = JSON.stringify((await admin.get('/api/v1/admin/organizations')).body);
      expect(body).not.toMatch(/Secreto|987654/);
      const [store] = (await read('organizations', adminStoreListSchema)).filter(
        (row) => row.organizationId === organizationId,
      );
      expect(store).toMatchObject({
        name: 'Loja da Ana',
        ownerEmail: 'ana@teste.dev',
        people: 1,
        products: 1,
        ordersTotal: 1,
        orders30: 1,
      });
      expect(store!.weekly.at(-1)).toBe(1);
      expect(store!.lastSeenAt).not.toBeNull();

      const overview = await read('overview?days=7', adminOverviewSchema);
      expect(overview.series).toHaveLength(14);
      expect(overview.orders.current).toBe(1);
      expect(overview.activePeople.current).toBeGreaterThanOrEqual(2);
      // Com uma loja só, o total vendido diria quanto ela vendeu.
      expect(overview.soldMinor.current).toBeNull();
    });

    it('keeps the subscription history and the people of a store', async () => {
      await admin
        .patch(`/api/v1/admin/subscriptions/${organizationId}`)
        .send({ plan: 'essential', status: 'trialing' })
        .expect(200);
      const detail = await read(`organizations/${organizationId}`, adminStoreDetailSchema);
      expect(detail.members).toMatchObject([{ email: 'ana@teste.dev', role: 'owner' }]);
      expect(detail.history[0]).toMatchObject({ toPlan: 'essential', toStatus: 'trialing' });
      expect(detail.history.length).toBeGreaterThanOrEqual(2);
      await admin.get(`/api/v1/admin/organizations/${SOME_ID}`).expect(404);
    });

    it('changes what a plan sells, for the stores already on it', async () => {
      const { catalog } = await read('plans', adminPlansSchema);
      expect(catalog.plans.essential).toMatchObject({ priceMonthlyMinor: '3900', people: 1 });
      await admin
        .patch(`/api/v1/admin/subscriptions/${organizationId}`)
        .send({ plan: 'essential', status: 'active' })
        .expect(200);
      const essential = {
        priceMonthlyMinor: '4900',
        people: 2,
        ordersPerMonth: null,
        features: ['finance'],
      };
      await admin
        .put('/api/v1/admin/plans')
        .send({ ...catalog, plans: { ...catalog.plans, essential } })
        .expect(204);
      const mine = subscriptionSchema.parse(
        (await ana.get('/api/v1/subscription').expect(200)).body,
      );
      expect(mine).toMatchObject({
        priceMonthlyMinor: '4900',
        limits: { people: 2, ordersPerMonth: null },
        features: ['finance'],
      });
      const saved = await read('plans', adminPlansSchema);
      expect(saved.stores.essential).toBe(1);
      expect(saved.history[0]).toMatchObject({ actorEmail: ADMIN });
      expect(saved.history[0]!.changes).toContain('Essencial, preço: R$ 39,00 → R$ 49,00');
      await admin
        .put('/api/v1/admin/plans')
        .send({ ...saved.catalog, trialDays: 0 })
        .expect(400);
    });

    it('discards what is past the promised retention', async () => {
      const { id: userId } = await context.prisma.user.findFirstOrThrow({
        where: { email: ADMIN },
      });
      await context.prisma.userActivityDay.create({
        data: { userId, day: new Date('2024-01-01T00:00:00Z') },
      });
      await discardExpired(context.prisma);
      const days = await context.prisma.userActivityDay.findMany({ where: { userId } });
      expect(days.every((row) => row.day.getUTCFullYear() > 2024)).toBe(true);
    });

    it('lists people without secrets', async () => {
      const response = await admin.get('/api/v1/admin/users').expect(200);
      const users = adminUserListSchema.parse(response.body);
      expect(users.map((user) => user.email).sort()).toEqual([ADMIN, 'ana@teste.dev']);
      expect(JSON.stringify(response.body)).not.toMatch(/password|token|secret|hash/i);
    });

    it('counts requests by declared route, never by the address asked for', async () => {
      await admin.get(`/api/v1/admin/organizations/${organizationId}`).expect(200);
      // A contagem é gravada depois da resposta.
      await vi.waitFor(
        async () => {
          const technical = await read('technical', adminTechnicalSchema);
          const routes = technical.routes.map((row) => row.route);
          expect(routes).toContain('/api/v1/admin/organizations/:organizationId');
          expect(JSON.stringify(routes)).not.toContain(organizationId);
        },
        { timeout: 15_000, interval: 200 },
      );
    });

    it('records a contact and shows it in the audit trail', async () => {
      await admin
        .post(`/api/v1/admin/organizations/${organizationId}/contacts`)
        .send({ channel: 'whatsapp', reason: 'trial' })
        .expect(204);
      await admin
        .post(`/api/v1/admin/organizations/${organizationId}/contacts`)
        .send({ channel: 'pombo', reason: 'trial' })
        .expect(400);
      const trail = await read('audit', adminAuditSchema);
      expect(trail).toContainEqual(
        expect.objectContaining({
          action: 'store.contacted',
          storeName: 'Loja da Ana',
          actorEmail: ADMIN,
        }),
      );
    });

    it('adds and removes cash entries, keeping a record of both', async () => {
      const entry = {
        kind: 'cost',
        description: 'Hospedagem',
        amountMinor: '10900',
        occurredOn: new Date().toISOString().slice(0, 10),
      };
      await admin.post('/api/v1/admin/finance/entries').send(entry).expect(204);
      await admin
        .post('/api/v1/admin/finance/entries')
        .send({ ...entry, amountMinor: '0' })
        .expect(400);
      const saved = await read('finance', adminFinanceSchema);
      expect(saved.entries).toMatchObject([entry]);
      expect(saved.months).toHaveLength(12);
      await admin.delete(`/api/v1/admin/finance/entries/${saved.entries[0]!.id}`).expect(204);
      expect((await read('finance', adminFinanceSchema)).entries).toEqual([]);
      const actions = (await read('audit', adminAuditSchema)).map((row) => row.action);
      expect(actions).toEqual(expect.arrayContaining(['entry.added', 'entry.removed']));
    });
  });
});
