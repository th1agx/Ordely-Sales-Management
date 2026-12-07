import { randomUUID } from 'node:crypto';
import type {
  AdminSubscriptionDto,
  CreatedApiKeyDto,
  MeDto,
  OrderDto,
  SubscriptionDto,
} from '@ordely/contracts';
import { GRACE_DAYS } from '@ordely/domain';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  type Client,
  type TestApp,
  addMember,
  createOrganization,
  createResource,
  createTestApp,
  databaseUrl,
  enableSecondFactor,
  invite,
  membershipIdOf,
  resetDatabase,
  signUp,
} from './support/app.js';

const DAY = 24 * 60 * 60 * 1000;
const ago = (days: number) => new Date(Date.now() - days * DAY);
const ADMIN = 'raiz@teste.dev';

describe.skipIf(!databaseUrl)('plans and subscription', () => {
  let context: TestApp;
  let ana: Client;
  let organizationId: string;

  beforeAll(async () => {
    context = await createTestApp({
      PLATFORM_ADMIN_EMAILS: ` ${ADMIN.toUpperCase()}, outro@teste.dev`,
    });
  });
  beforeEach(async () => {
    await resetDatabase(context.prisma);
    ana = await signUp(context, 'ana@teste.dev');
    organizationId = await createOrganization(ana, 'Loja da Ana');
  });
  afterAll(() => context.app.close());

  const set = (data: object) =>
    context.prisma.subscription.update({ where: { organizationId }, data });
  const plan = async (
    id: 'essential' | 'professional' | 'team',
    status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'pilot' = 'active',
    extra: object = {},
  ) => set({ plan: id, status, ...extra });
  const subscription = async (client: Client = ana) =>
    (await client.get('/api/v1/subscription').expect(200)).body as SubscriptionDto;
  const post = (client: Client, path: string, body: object = {}) =>
    client.post(`/api/v1/${path}`).set('Idempotency-Key', randomUUID()).send(body);

  /** `count` pedidos confirmados neste mês, direto no banco: criar tantos pela API demoraria. */
  async function ordersThisMonth(count: number) {
    const customer = await createResource(ana, 'customers', { name: 'Cliente' });
    const base = await context.prisma.order.count();
    await context.prisma.order.createMany({
      data: Array.from({ length: count }, (_, index) => ({
        id: randomUUID(),
        organizationId,
        number: 1000 + base + index,
        customerId: customer,
        lifecycle: 'confirmed' as const,
        fulfillmentStatus: 'awaiting_purchase' as const,
        financialStatus: 'pending' as const,
        currency: 'BRL',
        subtotalMinor: 100n,
        discountMinor: 0n,
        totalMinor: 100n,
        confirmedAt: new Date(),
      })),
    });
    return customer;
  }
  const productOf = (client: Client) => createResource(client, 'products', { name: 'Fone' });
  const newOrder = async (client: Client, customerId: string, draft = false) => {
    const productId = await productOf(client);
    return post(client, 'orders', {
      customerId,
      items: [{ productId, quantity: 1, unitPriceMinor: '1000' }],
      draft,
    });
  };

  it('starts every store as a pilot: everything on, nothing limited, nothing charged', async () => {
    const pilot = await subscription();
    expect(pilot).toMatchObject({
      plan: 'team',
      status: 'pilot',
      mode: 'full',
      planName: 'Gratuito',
      priceMonthlyMinor: null,
      limits: { people: null, ordersPerMonth: null },
      ordersLimit: { level: 'ok', percent: null },
      billingActive: false,
      usage: { people: 1, pendingInvitations: 0, ordersThisMonth: 0 },
    });
    expect(pilot.features).toEqual(['finance', 'paymentLink', 'accessProfiles', 'siteOrders']);
    const me = (await ana.get('/api/v1/me').expect(200)).body as MeDto;
    expect(me.platformAdmin).toBe(false);
    expect(me.organizations[0]?.subscription).toEqual({
      plan: 'team',
      status: 'pilot',
      mode: 'full',
      features: pilot.features,
    });
    // O banco de uma loja que já existia ganha a assinatura de piloto pela migration.
    expect(await context.prisma.subscription.count()).toBe(1);
  });

  it('shows every profile the plan, so a blocked feature has an explanation', async () => {
    for (const role of ['manager', 'seller', 'buyer'] as const) {
      const person = await addMember(context, ana, `${role}@teste.dev`, role);
      expect((await subscription(person)).status).toBe('pilot');
    }
  });

  it('refuses in the API a feature the plan does not include, and hides the numbers', async () => {
    await plan('essential');
    const refused = await ana.get('/api/v1/finance').expect(402);
    expect(refused.body.code).toBe('PLAN_FEATURE');
    const dashboard = (await ana.get('/api/v1/dashboard').expect(200)).body;
    expect(dashboard.period).toMatchObject({
      salesMinor: null,
      receivedMinor: null,
      realizedProfitMinor: null,
    });
    expect((await ana.get('/api/v1/orders/overview').expect(200)).body).toMatchObject({
      purchasedMinor: null,
      receivableMinor: null,
    });
    // O que todo plano tem segue funcionando.
    await createResource(ana, 'customers', { name: 'João' });
    expect(await subscription()).toMatchObject({
      plan: 'essential',
      features: [],
      planName: 'Essencial',
    });

    await plan('professional');
    await ana.get('/api/v1/finance').expect(200);
    expect((await ana.get('/api/v1/dashboard').expect(200)).body.period.salesMinor).not.toBeNull();
  });

  it('keeps the site orders for the Team plan, for the keys and for the orders alike', async () => {
    const key = (await ana.post('/api/v1/api-keys').send({ name: 'Site' }).expect(201))
      .body as CreatedApiKeyDto;
    const site = () =>
      request(context.app.getHttpServer())
        .post('/api/v1/integrations/orders')
        .set('Authorization', `Bearer ${key.key}`)
        .send({
          reference: '1',
          customer: { name: 'João' },
          items: [{ sku: 'X', quantity: 1, unitPriceMinor: '100' }],
        });
    await site().expect(201);
    await plan('professional');
    expect((await site().expect(402)).body.code).toBe('PLAN_FEATURE');
    expect((await ana.post('/api/v1/api-keys').send({ name: 'Outra' }).expect(402)).body.code).toBe(
      'PLAN_FEATURE',
    );
    await plan('team');
    await site().expect(200);
  });

  it('counts the people and the open invitations against the plan', async () => {
    await plan('essential');
    const alone = await post(ana, 'invitations', { email: 'a@teste.dev', role: 'seller' });
    expect(alone.status).toBe(402);
    expect(alone.body.code).toBe('PLAN_LIMIT_PEOPLE');

    await plan('professional');
    await invite(context, ana, 'a@teste.dev');
    await invite(context, ana, 'b@teste.dev');
    // O dono e dois convites em aberto enchem o plano de três pessoas.
    expect((await subscription()).usage).toMatchObject({ people: 1, pendingInvitations: 2 });
    const full = await post(ana, 'invitations', { email: 'c@teste.dev', role: 'seller' });
    expect(full.status).toBe(402);
    expect(full.body.title).toContain('3 pessoas');
  });

  it('does not let one open invitation take two seats, and frees the seat on revoke', async () => {
    await plan('professional');
    await addMember(context, ana, 'a@teste.dev');
    const first = await invite(context, ana, 'b@teste.dev');
    // Cheio: dono, um membro e um convite em aberto.
    expect((await post(ana, 'invitations', { email: 'c@teste.dev', role: 'seller' })).status).toBe(
      402,
    );
    // Convidar de novo o mesmo e-mail substitui o convite, e não ocupa outro lugar.
    await post(ana, 'invitations', { email: 'b@teste.dev', role: 'manager' }).expect(201);
    expect((await subscription()).usage).toMatchObject({ people: 2, pendingInvitations: 1 });
    await ana.delete(`/api/v1/invitations/${first.id}`).expect(404);
    const pending = (await ana.get('/api/v1/invitations').expect(200)).body as { id: string }[];
    await ana.delete(`/api/v1/invitations/${pending[0]!.id}`).expect(204);
    await post(ana, 'invitations', { email: 'c@teste.dev', role: 'seller' }).expect(201);
  });

  it('does not fill the last place twice with invitations sent at once', async () => {
    await plan('professional');
    await addMember(context, ana, 'a@teste.dev');
    const statuses = (
      await Promise.all(
        ['x@teste.dev', 'y@teste.dev', 'z@teste.dev'].map((email) =>
          post(ana, 'invitations', { email, role: 'seller' }),
        ),
      )
    ).map((response) => response.status);
    expect(statuses.sort()).toEqual([201, 402, 402]);
    expect((await subscription()).usage).toMatchObject({ people: 2, pendingInvitations: 1 });
  });

  it('holds a reactivation back when the plan is full', async () => {
    await plan('professional');
    await addMember(context, ana, 'a@teste.dev');
    await addMember(context, ana, 'b@teste.dev');
    const leaving = await membershipIdOf(ana, 'b@teste.dev');
    await ana.patch(`/api/v1/members/${leaving}`).send({ active: false }).expect(204);
    await invite(context, ana, 'c@teste.dev');
    const refused = await ana.patch(`/api/v1/members/${leaving}`).send({ active: true });
    expect(refused.status).toBe(402);
    expect(refused.body.code).toBe('PLAN_LIMIT_PEOPLE');
  });

  it('warns at 80% of the orders, asks for a plan at the limit and stops seven days later', async () => {
    await plan('essential');
    const customer = await ordersThisMonth(120);
    expect((await subscription()).ordersLimit).toMatchObject({ level: 'warning', percent: 80 });
    expect((await subscription()).usage.ordersThisMonth).toBe(120);

    await ordersThisMonth(30);
    expect((await subscription()).ordersLimit.level).toBe('over');
    // Passou do limite: ainda cria, e o relógio dos sete dias começa a contar.
    await newOrder(ana, customer).then((response) => expect(response.status).toBe(201));
    const started = await context.prisma.subscription.findUniqueOrThrow({
      where: { organizationId },
    });
    expect(started.ordersLimitExceededAt).not.toBeNull();

    await set({ ordersLimitExceededAt: ago(GRACE_DAYS + 1) });
    const blocked = await newOrder(ana, customer);
    expect(blocked.status).toBe(402);
    expect(blocked.body.code).toBe('PLAN_LIMIT_ORDERS');
    expect((await subscription()).ordersLimit.level).toBe('blocked');

    // Rascunho não conta; confirmá-lo, sim.
    const draft = await newOrder(ana, customer, true);
    expect(draft.status).toBe(201);
    const confirm = await post(ana, `orders/${(draft.body as OrderDto).id}/confirm`);
    expect(confirm.status).toBe(402);

    await plan('professional');
    await post(ana, `orders/${(draft.body as OrderDto).id}/confirm`).expect(200);
  });

  it('forgets the moment the limit was passed when the store is under it again', async () => {
    await plan('essential');
    const customer = await ordersThisMonth(5);
    await set({ ordersLimitExceededAt: ago(GRACE_DAYS + 1) });
    await newOrder(ana, customer).then((response) => expect(response.status).toBe(201));
    expect(
      (await context.prisma.subscription.findUniqueOrThrow({ where: { organizationId } }))
        .ordersLimitExceededAt,
    ).toBeNull();
  });

  it('turns read-only after seven days of late payment, and never deletes anything', async () => {
    await plan('professional', 'past_due', { pastDueSince: ago(GRACE_DAYS - 1) });
    await createResource(ana, 'customers', { name: 'Ainda pode' });
    expect(await subscription()).toMatchObject({ mode: 'full', status: 'past_due' });

    await set({ pastDueSince: ago(GRACE_DAYS + 1) });
    const before = {
      customers: await context.prisma.customer.count(),
      orders: await context.prisma.order.count(),
    };
    const refused = await ana.post('/api/v1/customers').send({ name: 'Novo' });
    expect(refused.status).toBe(402);
    expect(refused.body.code).toBe('SUBSCRIPTION_READ_ONLY');
    await ana.patch(`/api/v1/organizations/current`).send({ name: 'Outro nome' }).expect(402);
    // Ler e exportar seguem.
    await ana.get('/api/v1/customers').expect(200);
    await ana.get('/api/v1/orders').expect(200);
    expect(await subscription()).toMatchObject({ mode: 'read_only', readOnlyFrom: null });
    const me = (await ana.get('/api/v1/me').expect(200)).body as MeDto;
    expect(me.organizations[0]?.subscription.mode).toBe('read_only');
    expect({
      customers: await context.prisma.customer.count(),
      orders: await context.prisma.order.count(),
    }).toEqual(before);

    // Pagando, volta na hora.
    await set({ status: 'active', pastDueSince: null });
    await ana.post('/api/v1/customers').send({ name: 'De volta' }).expect(201);
  });

  it('turns read-only when the trial ends and when a canceled plan runs out', async () => {
    await plan('essential', 'trialing', { trialEndsAt: new Date(Date.now() + 5 * DAY) });
    // O teste é do Profissional.
    expect((await subscription()).features).toContain('finance');
    await ana.post('/api/v1/customers').send({ name: 'No teste' }).expect(201);
    await set({ trialEndsAt: ago(1) });
    await ana.post('/api/v1/customers').send({ name: 'Acabou' }).expect(402);

    await plan('professional', 'canceled', { periodEndsAt: new Date(Date.now() + 3 * DAY) });
    await ana.post('/api/v1/customers').send({ name: 'Até o fim do período' }).expect(201);
    await set({ periodEndsAt: ago(1) });
    await ana.post('/api/v1/customers').send({ name: 'Depois' }).expect(402);
  });

  it('applies the read-only mode to the site orders too', async () => {
    const key = (await ana.post('/api/v1/api-keys').send({ name: 'Site' }).expect(201))
      .body as CreatedApiKeyDto;
    await plan('team', 'past_due', { pastDueSince: ago(GRACE_DAYS + 1) });
    const response = await request(context.app.getHttpServer())
      .post('/api/v1/integrations/orders')
      .set('Authorization', `Bearer ${key.key}`)
      .send({
        reference: '1',
        customer: { name: 'João' },
        items: [{ sku: 'X', quantity: 1, unitPriceMinor: '1' }],
      });
    expect(response.status).toBe(402);
    expect(response.body.code).toBe('SUBSCRIPTION_READ_ONLY');
  });

  it('exports every record of the store, without secrets or images, while read-only', async () => {
    await plan('professional', 'past_due', { pastDueSince: ago(GRACE_DAYS + 1) });
    // Cria os dados antes de vencer, direto no banco.
    await context.prisma.customer.create({
      data: { organizationId, name: 'Cliente exportado', searchName: 'cliente exportado' },
    });
    await context.prisma.product.create({
      data: {
        organizationId,
        name: 'Produto',
        searchName: 'produto',
        sku: 'P01',
        estimatedCostMinor: 1234n,
        estimatedCostCurrency: 'USD',
      },
    });
    await context.prisma.apiKey.create({
      data: {
        organizationId,
        name: 'Chave',
        prefix: 'ordely_abcde',
        keyHash: 'hash-secreto',
        createdById: randomUUID(),
      },
    });
    const response = await ana.get('/api/v1/organizations/current/export').expect(200);
    expect(response.headers['content-disposition']).toMatch(
      /^attachment; filename="ordely-loja-da-ana-\d{4}-\d{2}-\d{2}\.json"$/,
    );
    const body = JSON.parse(response.text) as Record<string, Record<string, unknown>[]>;
    expect(body['customers']?.map((row) => row['name'])).toEqual(['Cliente exportado']);
    expect(body['products']?.[0]?.['estimated_cost_minor']).toBe('1234');
    expect(body['subscriptions']?.[0]).toMatchObject({ status: 'past_due' });
    expect(body['api_keys']?.[0]).toMatchObject({ name: 'Chave' });
    expect(response.text).not.toContain('hash-secreto');
    expect(response.text).not.toMatch(/"(token_hash|key_hash|secret)"/);
    expect(body['users']).toEqual([expect.objectContaining({ email: 'ana@teste.dev' })]);
    const audit = await context.prisma.auditEvent.findMany({
      where: { action: 'organization.exported' },
    });
    expect(audit).toHaveLength(1);
  });

  it('limits each person to a few exports per hour', async () => {
    for (let i = 0; i < 5; i += 1) {
      await ana.get('/api/v1/organizations/current/export').expect(200);
    }
    const refused = await ana.get('/api/v1/organizations/current/export').expect(429);
    expect(refused.body.code).toBe('TOO_MANY_REQUESTS');
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(3000);
  });

  it('lets only the owner export', async () => {
    const manager = await addMember(context, ana, 'gerente@teste.dev', 'manager');
    expect((await manager.get('/api/v1/organizations/current/export').expect(403)).body.code).toBe(
      'FORBIDDEN',
    );
  });

  describe('platform administration', () => {
    let admin: Client;
    beforeEach(async () => {
      admin = await signUp(context, ADMIN);
      await enableSecondFactor(admin);
    });

    const log = () => context.prisma.adminAccessLog.findMany({ orderBy: { occurredAt: 'asc' } });

    it('asks the administrator for a session opened with the second factor', async () => {
      await context.prisma.session.updateMany({ data: { mfaVerifiedAt: null } });
      const without = await admin.get('/api/v1/admin/subscriptions').expect(403);
      expect(without.body.code).toBe('ADMIN_MFA_REQUIRED');
      await admin
        .patch(`/api/v1/admin/subscriptions/${organizationId}`)
        .send({ status: 'pilot' })
        .expect(403);
      // Passadas doze horas, é preciso entrar de novo.
      await context.prisma.session.updateMany({ data: { mfaVerifiedAt: ago(0.51) } });
      await admin.get('/api/v1/admin/session').expect(403);
      await context.prisma.session.updateMany({ data: { mfaVerifiedAt: ago(0.4) } });
      await admin.get('/api/v1/admin/session').expect(200);
      expect(await log()).toHaveLength(1);
    });

    it('records what the administrator read and changed, and never lets it be rewritten', async () => {
      await admin.get('/api/v1/admin/subscriptions').expect(200);
      await admin
        .patch(`/api/v1/admin/subscriptions/${organizationId}`)
        .send({ plan: 'essential', status: 'active' })
        .expect(200);
      expect(await log()).toEqual([
        expect.objectContaining({ action: 'GET /api/v1/admin/subscriptions' }),
        expect.objectContaining({
          action: 'subscription.changed',
          targetOrganizationId: organizationId,
          data: {
            before: { plan: 'team', status: 'pilot' },
            after: { plan: 'essential', status: 'active' },
          },
        }),
      ]);
      await expect(context.prisma.adminAccessLog.deleteMany()).rejects.toThrow(/append-only/);
    });

    it('answers 404 to everyone who does not take care of the platform', async () => {
      await ana.get('/api/v1/admin/subscriptions').expect(404);
      await ana
        .patch(`/api/v1/admin/subscriptions/${organizationId}`)
        .send({ status: 'pilot' })
        .expect(404);
      await request(context.app.getHttpServer()).get('/api/v1/admin/subscriptions').expect(401);
      expect(((await ana.get('/api/v1/me').expect(200)).body as MeDto).platformAdmin).toBe(false);
      expect(((await admin.get('/api/v1/me').expect(200)).body as MeDto).platformAdmin).toBe(true);
    });

    it('lists the stores with their plan and owner, and nothing of their business', async () => {
      await createResource(ana, 'customers', { name: 'Cliente secreto da Ana' });
      await plan('professional', 'trialing', { trialEndsAt: new Date(Date.now() + 5 * DAY) });
      const response = await admin.get('/api/v1/admin/subscriptions').expect(200);
      const rows = response.body as AdminSubscriptionDto[];
      expect(rows).toEqual([
        expect.objectContaining({
          organizationId,
          name: 'Loja da Ana',
          ownerName: 'ana',
          ownerEmail: 'ana@teste.dev',
          plan: 'professional',
          status: 'trialing',
          mode: 'full',
          people: 1,
        }),
      ]);
      expect(Object.keys(rows[0]!).sort()).toEqual(
        [
          'createdAt',
          'mode',
          'name',
          'organizationId',
          'ownerEmail',
          'ownerName',
          'pastDueSince',
          'people',
          'periodEndsAt',
          'plan',
          'status',
          'trialEndsAt',
        ].sort(),
      );
      expect(response.text).not.toContain('Cliente secreto da Ana');
    });

    it('changes a plan by hand, with the dates that make sense for each status', async () => {
      const url = `/api/v1/admin/subscriptions/${organizationId}`;
      const trial = await admin
        .patch(url)
        .send({ plan: 'professional', status: 'trialing' })
        .expect(200);
      expect(trial.body).toMatchObject({
        plan: 'professional',
        status: 'trialing',
        pastDueSince: null,
      });
      const days = (new Date(trial.body.trialEndsAt).getTime() - Date.now()) / DAY;
      expect(days).toBeGreaterThan(13.9);
      expect(days).toBeLessThan(14.1);

      const late = await admin.patch(url).send({ status: 'past_due' }).expect(200);
      expect(late.body).toMatchObject({ status: 'past_due', trialEndsAt: null });
      expect(late.body.pastDueSince).not.toBeNull();
      expect((await subscription()).mode).toBe('full');

      const stale = await admin
        .patch(url)
        .send({ pastDueSince: ago(GRACE_DAYS + 2).toISOString() })
        .expect(200);
      expect(stale.body.mode).toBe('read_only');
      await ana.post('/api/v1/customers').send({ name: 'Barrado' }).expect(402);

      const pilot = await admin.patch(url).send({ status: 'pilot' }).expect(200);
      expect(pilot.body).toMatchObject({ status: 'pilot', pastDueSince: null, mode: 'full' });
      await ana.post('/api/v1/customers').send({ name: 'Liberado' }).expect(201);

      const audit = await context.prisma.auditEvent.findMany({
        where: { action: 'subscription.changed' },
      });
      expect(audit).toHaveLength(4);
      expect(audit[0]?.organizationId).toBe(organizationId);
    });

    it('refuses an empty or invalid change and an unknown store', async () => {
      const url = `/api/v1/admin/subscriptions/${organizationId}`;
      await admin.patch(url).send({}).expect(400);
      await admin.patch(url).send({ plan: 'gratis' }).expect(400);
      await admin.patch(url).send({ status: 'quebrado' }).expect(400);
      await admin
        .patch(`/api/v1/admin/subscriptions/${randomUUID()}`)
        .send({ status: 'pilot' })
        .expect(404);
    });
  });
});
