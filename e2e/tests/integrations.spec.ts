import { expect } from '@playwright/test';
import {
  confirmAction,
  createOrganization,
  expectAccessible,
  post,
  signUp,
  test,
  uniqueEmail,
} from '../support/app.js';

test('o site envia um pedido com a chave da loja, que chega como rascunho', async ({
  page,
  request,
}) => {
  await signUp(page, 'Ana', uniqueEmail('site'));
  await createOrganization(page, 'Loja da Ana');
  const fone = await post(page, '/products', { name: 'Fone', suggestedPriceMinor: '9000' });
  const { sku } = (await (await page.request.get(`/api/v1/products/${fone.id}`)).json()) as {
    sku: string;
  };
  const sheet = page.getByRole('dialog');

  await page.goto('/configuracoes?area=integracoes');
  await expect(page.getByText('Nenhuma chave ainda.')).toBeVisible();
  await expectAccessible(page, 'configurações com a seção de pedidos do site');
  await page.getByRole('button', { name: 'Criar chave' }).click();
  await sheet.getByLabel('Nome').fill('Loja virtual');
  await sheet.getByRole('button', { name: 'Criar chave' }).click();
  await expect(sheet.getByText('Esta é a única vez que a chave aparece.')).toBeVisible();
  const key = await sheet.getByLabel('Chave', { exact: true }).inputValue();
  expect(key).toMatch(/^ordely_/);
  await expectAccessible(page, 'chave criada');
  await sheet.getByRole('button', { name: 'Já guardei' }).click();
  await expect(page.getByText(`${key.slice(0, 12)}…`)).toBeVisible();
  await expect(page.getByText('ainda não usada')).toBeVisible();

  // O servidor do site não tem sessão nem origem: só a chave.
  const order = {
    reference: '1001',
    source: 'shopify',
    customer: { name: 'João da Silva', phone: '45 99988-7766' },
    items: [
      { sku, name: 'Fone', quantity: 2, unitPriceMinor: '9000' },
      { sku: 'NAO-EXISTE', name: 'Camiseta', quantity: 1, unitPriceMinor: '5000' },
    ],
    paid: { amountMinor: '18000', method: 'pix' },
  };
  const headers = { Authorization: `Bearer ${key}` };
  const sent = await request.post('/api/v1/integrations/orders', { headers, data: order });
  expect(sent.status()).toBe(201);
  const received = (await sent.json()) as { id: string; unmatchedItems: unknown[] };
  expect(received.unmatchedItems).toHaveLength(1);

  await page.goto(`/pedidos/${received.id}`);
  await expect(page.getByRole('heading', { name: /^Pedido #\d+$/ })).toBeVisible();
  await expect(page.getByText('Pedido recebido de Shopify, nº 1001')).toBeVisible();
  await expect(page.getByText(/1x Camiseta \(NAO-EXISTE\)/)).toBeVisible();
  await expect(
    page.getByText(/O site informou um pagamento de R\$\s*180,00 \(Pix\)/),
  ).toBeVisible();
  await expect(page.getByText('Rascunho recebido de Shopify, nº 1001')).toBeVisible();
  await expectAccessible(page, 'rascunho recebido do site');

  // O vendedor confere e confirma; o pagamento do site segue à vista, até ser registrado.
  await page.getByRole('button', { name: 'Confirmar pedido' }).click();
  await expect(page.getByText('Pedido confirmado.')).toBeVisible();
  await expect(page.getByText('Itens que a Ordely não colocou no pedido:')).toHaveCount(0);
  await expect(page.getByText(/que ainda não está registrado/)).toBeVisible();

  // Reenviar o mesmo pedido não cria outro.
  const again = await request.post('/api/v1/integrations/orders', { headers, data: order });
  expect(again.status()).toBe(200);
  expect(await again.json()).toMatchObject({ id: received.id, repeated: true });
  const list = (await (await page.request.get('/api/v1/orders')).json()) as { items: unknown[] };
  expect(list.items).toHaveLength(1);

  // Revogada, a chave deixa de valer na hora.
  await page.goto('/configuracoes?area=integracoes');
  await expect(page.getByText(/usada em/)).toBeVisible();
  await page.getByRole('button', { name: 'Revogar a chave Loja virtual' }).click();
  await confirmAction(page, 'Revogar chave');
  await expect(page.getByText('Chave revogada.')).toBeVisible();
  await expect(page.getByText('Nenhuma chave ainda.')).toBeVisible();
  const refused = await request.post('/api/v1/integrations/orders', {
    headers,
    data: { ...order, reference: '1002' },
  });
  expect(refused.status()).toBe(401);
});
