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

describe.skipIf(!databaseUrl)('catalog', () => {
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

  const create = (body: object) => ana.post('/api/v1/products').send(body);
  const skuOf = async (body: object) => (await create(body).expect(201)).body.sku as string;
  const namesFor = async (query: Record<string, string>) => {
    const response = await ana.get('/api/v1/products').query(query).expect(200);
    return (response.body.items as { name: string }[]).map((item) => item.name);
  };

  it('requires only the name and numbers the products in sequence', async () => {
    const response = await create({ name: 'Fone Bluetooth' }).expect(201);
    expect(response.body).toMatchObject({
      sku: 'P01',
      active: true,
      category: null,
      estimatedCost: null,
      suggestedPriceMinor: null,
    });
    expect(await skuOf({ name: 'Smartwatch' })).toBe('P02');
  });

  it('never repeats a SKU when products are created at the same time', async () => {
    const skus = await Promise.all(
      Array.from({ length: 8 }, (_, index) => skuOf({ name: `Produto ${index}` })),
    );
    expect(new Set(skus).size).toBe(8);
    expect(skus.sort()).toEqual(['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08']);
  });

  it('keeps the SKU out of the client’s hands', async () => {
    expect(await skuOf({ name: 'Do fornecedor', sku: 'MEU-CODIGO' })).toBe('P01');
    const id = await createResource(ana, 'products', { name: 'Outro' });
    const updated = await ana
      .patch(`/api/v1/products/${id}`)
      .send({ sku: 'P99', name: 'Renomeado' })
      .expect(200);
    expect(updated.body).toMatchObject({ sku: 'P02', name: 'Renomeado' });
  });

  it('previews the next SKU without spending it', async () => {
    const preview = async () => (await ana.get('/api/v1/products/next-sku').expect(200)).body.sku;
    expect(await preview()).toBe('P01');
    expect(await preview()).toBe('P01');
    expect(await skuOf({ name: 'A' })).toBe('P01');
    expect(await preview()).toBe('P02');
  });

  it('skips a number whose code an older prefix already used', async () => {
    const setPrefix = (skuPrefix: string) =>
      ana
        .patch('/api/v1/organizations/current')
        .send({ name: 'Loja da Ana', baseCurrency: 'BRL', skuPrefix })
        .expect(200);
    await setPrefix('P1');
    expect(await skuOf({ name: 'Antigo' })).toBe('P101');
    await setPrefix('P');
    // Equivale a ter chegado ao centésimo primeiro produto.
    await context.prisma.organization.updateMany({ data: { nextSkuNumber: 101 } });
    expect(await skuOf({ name: 'Novo' })).toBe('P102');
  });

  it('applies a new prefix only to new products', async () => {
    const first = await createResource(ana, 'products', { name: 'Antigo' });
    await ana
      .patch('/api/v1/organizations/current')
      .send({ name: 'Loja da Ana', baseCurrency: 'BRL', skuPrefix: 'OR' })
      .expect(200);
    expect(await skuOf({ name: 'Novo' })).toBe('OR02');
    expect((await ana.get(`/api/v1/products/${first}`)).body.sku).toBe('P01');
    await ana
      .patch('/api/v1/organizations/current')
      .send({ name: 'Loja da Ana', baseCurrency: 'BRL', skuPrefix: 'com espaço' })
      .expect(400);
  });

  it('stores money without losing precision', async () => {
    const response = await create({
      name: 'Notebook',
      estimatedCost: { amountMinor: '999999999999999', currency: 'PYG' },
      suggestedPriceMinor: '459990',
    }).expect(201);
    expect(response.body.estimatedCost).toEqual({
      amountMinor: '999999999999999',
      currency: 'PYG',
    });
    expect(response.body.suggestedPriceMinor).toBe('459990');
    await create({ name: 'X', suggestedPriceMinor: '-1' }).expect(400);
    await create({ name: 'X', suggestedPriceMinor: '10.5' }).expect(400);
    await create({ name: 'X', estimatedCost: { amountMinor: '1', currency: 'XXX' } }).expect(400);

    const cleared = await ana
      .patch(`/api/v1/products/${response.body.id}`)
      .send({ estimatedCost: null })
      .expect(200);
    expect(cleared.body.estimatedCost).toBeNull();
    expect(cleared.body.suggestedPriceMinor).toBe('459990');
  });

  it('suggests similar names, ignoring spaces and one typing mistake', async () => {
    for (const name of ['iPhone 15', 'Câmera GoPro', 'Fone de ouvido JBL']) {
      await createResource(ana, 'products', { name });
    }
    expect(await namesFor({ search: 'iphone15' })).toEqual(['iPhone 15']);
    expect((await namesFor({ search: 'camera' }))[0]).toBe('Câmera GoPro');
    expect((await namesFor({ search: 'fone de ovido' }))[0]).toBe('Fone de ouvido JBL');
    expect((await namesFor({ search: 'P02' }))[0]).toBe('Câmera GoPro');
  });

  it('hides inactive products from the default search and never deletes them', async () => {
    const id = await createResource(ana, 'products', { name: 'Relógio' });
    await ana.delete(`/api/v1/products/${id}`).expect(404);
    await ana.patch(`/api/v1/products/${id}`).send({ active: false }).expect(200);
    expect(await namesFor({ search: 'relogio' })).toEqual([]);
    expect(await namesFor({ search: 'relogio', status: 'all' })).toEqual(['Relógio']);
    expect(await namesFor({ status: 'inactive' })).toEqual(['Relógio']);
    // O número gasto não volta.
    expect(await skuOf({ name: 'Outro' })).toBe('P02');
  });

  it('manages categories, keeping the products when one is removed', async () => {
    const categoryId = await createResource(ana, 'categories', { name: 'Áudio' });
    await ana.post('/api/v1/categories').send({ name: 'áudio' }).expect(409);
    const id = await createResource(ana, 'products', { name: 'Caixa de som', categoryId });
    expect(await namesFor({ categoryId })).toEqual(['Caixa de som']);
    expect(await namesFor({ categoryId, search: 'caixa' })).toEqual(['Caixa de som']);
    await ana.patch(`/api/v1/categories/${categoryId}`).send({ name: 'Som' }).expect(200);
    await ana.delete(`/api/v1/categories/${categoryId}`).expect(204);
    expect((await ana.get(`/api/v1/products/${id}`)).body.category).toBeNull();
  });

  it('lets members register products', async () => {
    const member = await addMember(context, ana, 'membro@teste.dev');
    await member.post('/api/v1/products').send({ name: 'Do membro' }).expect(201);
  });

  it('orders by price, with the products without one at the end', async () => {
    await create({ name: 'Barato', suggestedPriceMinor: '100' }).expect(201);
    await create({ name: 'Caro', suggestedPriceMinor: '900' }).expect(201);
    await create({ name: 'Avulso' }).expect(201);
    expect(await namesFor({ sort: 'price_desc' })).toEqual(['Caro', 'Barato', 'Avulso']);
    expect(await namesFor({ sort: 'price_asc' })).toEqual(['Barato', 'Caro', 'Avulso']);
  });
});
