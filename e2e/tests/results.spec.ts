import { expect } from '@playwright/test';
import {
  choose,
  confirmAction,
  createOrganization,
  expectAccessible,
  post,
  signUp,
  test,
  uniqueEmail,
} from '../support/app.js';

test('mostra o custo e o lucro do estimado ao realizado, com despesas e taxas', async ({
  page,
}) => {
  await signUp(page, 'Ana', uniqueEmail('resultado'));
  await createOrganization(page, 'Loja da Ana');
  const product = await post(page, '/products', {
    name: 'Fone',
    estimatedCost: { amountMinor: '1000', currency: 'USD' },
  });
  const customer = await post(page, '/customers', { name: 'João' });
  const order = await post(page, '/orders', {
    customerId: customer.id,
    items: [{ productId: product.id, quantity: 2, unitPriceMinor: '10000' }],
  });
  const result = page.getByRole('region', { name: 'Resultado', exact: true });
  const sheet = page.getByRole('dialog');

  // Sem taxa para o dólar, o custo é incompleto, nunca zero.
  await page.goto(`/pedidos/${order.id}`);
  await expect(result.getByText('custo incompleto').first()).toBeVisible();
  await expectAccessible(page, 'pedido com custo incompleto');

  await page.goto('/configuracoes');
  await page.getByRole('button', { name: /^Integrações e taxas/ }).click();
  await page.getByLabel('Taxa de USD em BRL').fill('5,00');
  await page.getByRole('listitem').filter({ hasText: '1 USD' }).getByRole('button').click();
  await expect(page.getByText('Taxa salva.')).toBeVisible();
  await expectAccessible(page, 'configurações com taxas');

  await page.goto(`/pedidos/${order.id}`);
  await expect(result).toContainText(/Custo estimado≈\sR\$\s100,00/);
  await expect(result).toContainText(/Lucro estimado≈\sR\$\s100,00/);

  const cycle = await post(page, '/purchase-cycles', { name: 'Viagem', startsOn: '2026-12-12' });
  await post(page, `/purchase-cycles/${cycle.id}/purchases`, {
    productId: product.id,
    quantity: 2,
    unitCost: { amountMinor: '900', currency: 'USD' },
    exchangeRate: '5',
  });
  await page.goto(`/compras/${cycle.id}`);
  await page.getByRole('button', { name: 'Registrar despesa' }).click();
  await sheet.getByLabel('Descrição').fill('Frete');
  await sheet.getByLabel('Valor em BRL').fill('1000');
  await expectAccessible(page, 'registrar despesa');
  await sheet.getByRole('button', { name: 'Registrar despesa' }).click();
  const listResult = page.getByRole('region', { name: 'Resultado da lista' });
  await expect(listResult).toContainText(/Margem\s*R\$\s100,00/);
  await expect(listResult).toContainText('Frete');
  await expectAccessible(page, 'resultado da lista');

  await page.goto(`/pedidos/${order.id}`);
  await expect(result).toContainText(/Custo realizadoR\$\s90,00/);
  await expect(result).toContainText(/Despesas rateadasR\$\s10,00/);
  await expect(result).toContainText(/Lucro realizadoR\$\s100,00/);
  await expectAccessible(page, 'pedido com lucro realizado');

  await page.goto('/compras');
  await page.getByRole('link', { name: 'Despesas gerais' }).click();
  await page.getByRole('button', { name: 'Nova despesa' }).click();
  await sheet.getByLabel('Descrição').fill('Internet');
  await choose(sheet, 'Moeda', /^CNY/);
  await sheet.getByLabel('Valor em CNY').fill('10000');
  await sheet.getByLabel('Taxa: 1 CNY em BRL').fill('0,75');
  await sheet.getByRole('button', { name: 'Registrar despesa' }).click();
  await expect(page.getByText(/R\$\s75,00/).first()).toBeVisible();
  await expectAccessible(page, 'despesas gerais');
  await page.getByRole('button', { name: 'Excluir Internet' }).click();
  await confirmAction(page, 'Excluir despesa');
  await expect(page.getByText('Nenhuma despesa geral neste período.')).toBeVisible();
});
