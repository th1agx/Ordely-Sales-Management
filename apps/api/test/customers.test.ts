import { randomUUID } from 'node:crypto';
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

describe.skipIf(!databaseUrl)('customers', () => {
  let context: TestApp;
  let ana: Client;

  beforeAll(async () => {
    context = await createTestApp();
  });
  beforeEach(async () => {
    await resetDatabase(context.prisma);
    ana = await signUp(context, 'ana@teste.dev');
    await createOrganization(ana, 'Loja da Ana');
  });
  afterAll(() => context.app.close());

  const namesFor = async (query: Record<string, string>) => {
    const response = await ana.get('/api/v1/customers').query(query).expect(200);
    return (response.body.items as { name: string }[]).map((item) => item.name);
  };

  it('requires only the name and normalizes the phones', async () => {
    const response = await ana
      .post('/api/v1/customers')
      .send({ name: '  João Silva ', phone: '(45) 99988-7766', email: '' })
      .expect(201);
    expect(response.body).toMatchObject({
      name: 'João Silva',
      phone: '+5545999887766',
      email: null,
      notes: null,
      archived: false,
    });
    await ana.post('/api/v1/customers').send({ name: '   ' }).expect(400);
    await ana.post('/api/v1/customers').send({ name: 'Ana', email: 'torto' }).expect(400);
  });

  it('stores the document without punctuation, checks its digits and keeps it unique', async () => {
    const response = await ana
      .post('/api/v1/customers')
      .send({ name: 'João', document: '529.982.247-25' })
      .expect(201);
    expect(response.body.document).toBe('52998224725');
    await ana
      .post('/api/v1/customers')
      .send({ name: 'Maria', document: '529.982.247-24' })
      .expect(400);
    const taken = await ana
      .post('/api/v1/customers')
      .send({ name: 'Maria', document: '52998224725' })
      .expect(409);
    expect(taken.body.code).toBe('CUSTOMER_DOCUMENT_TAKEN');
    // O CNPJ com letras, em vigor desde julho de 2026.
    await ana
      .post('/api/v1/customers')
      .send({ name: 'Loja', document: '12.abc.345/01de-35' })
      .expect(201)
      .expect((res) => expect(res.body.document).toBe('12ABC34501DE35'));
    // Sem documento continua valendo: pedidos de integrações chegam sem ele.
    await ana.post('/api/v1/customers').send({ name: 'Sem documento' }).expect(201);
  });

  it('builds the address line from its parts and keeps the old line otherwise', async () => {
    const created = await ana
      .post('/api/v1/customers')
      .send({
        name: 'João',
        postalCode: '30110-000',
        street: 'Rua das Flores',
        streetNumber: '120',
        complement: 'apto 3',
        district: 'Centro',
        city: 'Belo Horizonte',
        state: 'mg',
      })
      .expect(201);
    expect(created.body).toMatchObject({
      state: 'MG',
      address: 'Rua das Flores, 120 - apto 3, Centro, Belo Horizonte - MG, 30110-000',
    });
    const changed = await ana
      .patch(`/api/v1/customers/${created.body.id}`)
      .send({ streetNumber: '200' })
      .expect(200);
    expect(changed.body.address).toBe(
      'Rua das Flores, 200 - apto 3, Centro, Belo Horizonte - MG, 30110-000',
    );
    const old = await ana
      .post('/api/v1/customers')
      .send({ name: 'Maria', address: 'Rua Velha, 1' })
      .expect(201);
    const renamed = await ana
      .patch(`/api/v1/customers/${old.body.id}`)
      .send({ name: 'Maria Souza' })
      .expect(200);
    expect(renamed.body.address).toBe('Rua Velha, 1');
  });

  it('erases a customer’s personal data on request and keeps the orders', async () => {
    const id = await createResource(ana, 'customers', {
      name: 'João Silva',
      phone: '(45) 99988-7766',
      whatsapp: '(45) 99988-7766',
      email: 'joao@cliente.dev',
      document: '529.982.247-25',
      address: 'Rua das Flores, 10',
      notes: 'Prefere Pix',
    });
    const productId = await createResource(ana, 'products', { name: 'Fone' });
    const order = (
      await ana
        .post('/api/v1/orders')
        .set('Idempotency-Key', randomUUID())
        .send({ customerId: id, items: [{ productId, quantity: 1, unitPriceMinor: '5000' }] })
        .expect(201)
    ).body as { id: string; number: number };

    // Sem volta: o Vendedor não pode, quem gerencia a loja pode.
    const seller = await addMember(context, ana, 'beto@teste.dev', 'seller');
    await seller.post(`/api/v1/customers/${id}/anonymize`).expect(403);
    const erased = (await ana.post(`/api/v1/customers/${id}/anonymize`).expect(200)).body as {
      number: number;
    };
    expect(erased).toMatchObject({
      name: `Cliente removido nº ${erased.number}`,
      phone: null,
      whatsapp: null,
      email: null,
      document: null,
      address: null,
      notes: null,
      archived: true,
      anonymized: true,
    });
    await ana.post(`/api/v1/customers/${id}/anonymize`).expect(409);
    await ana.patch(`/api/v1/customers/${id}`).send({ phone: '45999887766' }).expect(409);
    await ana.patch(`/api/v1/customers/${id}`).send({ archived: false }).expect(409);

    // O pedido e o total continuam; nada do que foi apagado é achado pela busca nem guardado.
    const kept = (await ana.get(`/api/v1/orders/${order.id}`).expect(200)).body;
    expect(kept).toMatchObject({ totalMinor: '5000', customer: { id, phone: null } });
    expect(await namesFor({ search: 'joao', status: 'archived' })).toEqual([]);
    const row = await context.prisma.customer.findUniqueOrThrow({ where: { id } });
    expect(JSON.stringify(row)).not.toMatch(/João|joao|99988|Flores|Pix/);
    const events = await context.prisma.auditEvent.findMany({ where: { entityId: id } });
    expect(events.map((event) => [event.action, event.data])).toEqual([
      ['customer.anonymized', null],
    ]);
  });

  it('finds names without accents and with one typing mistake', async () => {
    for (const name of ['João Silva', 'Maria Oliveira', 'Pedro Souza', 'Joana Prado']) {
      await createResource(ana, 'customers', { name });
    }
    expect((await namesFor({ search: 'joao' }))[0]).toBe('João Silva');
    expect((await namesFor({ search: 'JOÃO' }))[0]).toBe('João Silva');
    expect((await namesFor({ search: 'mria' }))[0]).toBe('Maria Oliveira');
    expect((await namesFor({ search: 'olivera' }))[0]).toBe('Maria Oliveira');
    expect((await namesFor({ search: 'pedro sousa' }))[0]).toBe('Pedro Souza');
    expect(await namesFor({ search: 'xyz' })).toEqual([]);
    expect(await namesFor({ search: '%' })).toEqual([]);
  });

  it('finds by phone digits and warns about a number already in use', async () => {
    await createResource(ana, 'customers', { name: 'João', whatsapp: '45 99988-7766' });
    expect(await namesFor({ search: '99988' })).toEqual(['João']);
    expect(await namesFor({ phone: '+55 45 99988-7766' })).toEqual(['João']);
    expect(await namesFor({ phone: '45 91111-2222' })).toEqual([]);
    // Duplicado é aviso, não bloqueio.
    await ana.post('/api/v1/customers').send({ name: 'Filha', phone: '45999887766' }).expect(201);
  });

  it('archives instead of deleting, and restores', async () => {
    const id = await createResource(ana, 'customers', { name: 'Pedro', notes: 'paga no dia 5' });
    await ana.delete(`/api/v1/customers/${id}`).expect(404);
    await ana.patch(`/api/v1/customers/${id}`).send({ archived: true }).expect(200);
    expect(await namesFor({})).toEqual([]);
    expect(await namesFor({ search: 'pedro' })).toEqual([]);
    expect(await namesFor({ status: 'archived' })).toEqual(['Pedro']);
    const restored = await ana
      .patch(`/api/v1/customers/${id}`)
      .send({ archived: false })
      .expect(200);
    expect(restored.body).toMatchObject({ archived: false, notes: 'paga no dia 5' });
  });

  it('changes only the fields that were sent', async () => {
    const id = await createResource(ana, 'customers', {
      name: 'Maria',
      phone: '45999887766',
      address: 'Rua A',
    });
    const response = await ana.patch(`/api/v1/customers/${id}`).send({ address: '' }).expect(200);
    expect(response.body).toMatchObject({
      name: 'Maria',
      phone: '+5545999887766',
      address: null,
    });
  });

  it('pages the list', async () => {
    for (const name of ['Carla', 'Ana', 'Bruno']) await createResource(ana, 'customers', { name });
    const response = await ana.get('/api/v1/customers').query({ limit: 2, offset: 2 }).expect(200);
    expect(response.body.total).toBe(3);
    expect(response.body.items.map((item: { name: string }) => item.name)).toEqual(['Carla']);
  });

  it('lists who bought most recently first, then the rest by name', async () => {
    const [ana1, bia, caio, davi] = await Promise.all(
      ['Ana Souza', 'Bia Lima', 'Caio Reis', 'Davi Neto'].map((name) =>
        createResource(ana, 'customers', { name }),
      ),
    );
    const product = await createResource(ana, 'products', { name: 'Fone' });
    const order = (customerId: string | undefined) =>
      ana
        .post('/api/v1/orders')
        .set('Idempotency-Key', crypto.randomUUID())
        .send({
          customerId,
          items: [{ productId: product, quantity: 1, unitPriceMinor: '1000' }],
        })
        .expect(201);
    await order(caio);
    await order(ana1);
    await order(caio);
    // Davi e Bia não têm pedido: entram depois, por nome. O mais recente (Caio) vem primeiro.
    expect(bia && davi).toBeTruthy();
    expect(await namesFor({ sort: 'recent' })).toEqual([
      'Caio Reis',
      'Ana Souza',
      'Bia Lima',
      'Davi Neto',
    ]);
    expect(await namesFor({ sort: 'recent', limit: '2' })).toEqual(['Caio Reis', 'Ana Souza']);
    expect(await namesFor({})).toEqual(['Ana Souza', 'Bia Lima', 'Caio Reis', 'Davi Neto']);
  });

  it('orders by what is owed and by what was bought, leaving who has neither at the end', async () => {
    const bia = await createResource(ana, 'customers', { name: 'Bia Lima' });
    const caio = await createResource(ana, 'customers', { name: 'Caio Reis' });
    await createResource(ana, 'customers', { name: 'Ana Souza' });
    const product = await createResource(ana, 'products', { name: 'Fone' });
    const order = (customerId: string, unitPriceMinor: string, paidMinor?: string) =>
      ana
        .post('/api/v1/orders')
        .set('Idempotency-Key', crypto.randomUUID())
        .send({
          customerId,
          items: [{ productId: product, quantity: 1, unitPriceMinor }],
          ...(paidMinor ? { advance: { amountMinor: paidMinor, method: 'pix' } } : {}),
        })
        .expect(201);
    await order(bia, '5000', '4000');
    await order(caio, '2000');
    expect(await namesFor({ sort: 'balance' })).toEqual(['Caio Reis', 'Bia Lima', 'Ana Souza']);
    expect(await namesFor({ sort: 'purchased' })).toEqual(['Bia Lima', 'Caio Reis', 'Ana Souza']);
  });
});
