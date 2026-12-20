import { expect } from '@playwright/test';
import {
  chooseAction,
  createOrganization,
  expectAccessible,
  recordStatus,
  post,
  signUp,
  test,
  uniqueEmail,
} from '../support/app.js';

/** Um cliente com três pedidos em aberto: R$ 100,00, R$ 60,00 e R$ 40,00. */
async function threeOrders(page: import('@playwright/test').Page) {
  const product = await post(page, '/products', { name: 'Fone' });
  const customer = await post(page, '/customers', { name: 'João' });
  const order = (price: string) =>
    post(page, '/orders', {
      customerId: customer.id,
      items: [{ productId: product.id, quantity: 1, unitPriceMinor: price }],
    });
  return {
    product,
    customer,
    orders: [await order('10000'), await order('6000'), await order('4000')],
  };
}

test('recebe um valor só de um cliente e reparte entre os pedidos', async ({ page }) => {
  await signUp(page, 'Ana', uniqueEmail('receber'));
  await createOrganization(page, 'Loja da Ana');
  const { customer, orders } = await threeOrders(page);

  await page.goto(`/clientes/${customer.id}`);
  await chooseAction(page, 'Receber');
  const sheet = page.getByRole('dialog', { name: 'Receber' });

  // Sem mexer em nada, o valor sugerido é tudo o que o cliente deve, repartido do mais antigo.
  await expect(sheet.getByLabel('Valor no pedido #1 em BRL')).toHaveValue('100,00');
  await expect(sheet.getByLabel('Valor no pedido #3 em BRL')).toHaveValue('40,00');

  // Um valor acima do que ele deve não passa.
  await sheet.getByLabel('Valor recebido em BRL').fill('30000');
  await expect(sheet.getByText(/O cliente deve R\$\s200,00 no total\./)).toBeVisible();
  await expect(sheet.getByRole('button', { name: /^Registrar/ })).toBeDisabled();

  // R$ 120,00: o primeiro pedido quita e o segundo recebe R$ 20,00.
  await sheet.getByLabel('Valor recebido em BRL').fill('12000');
  await expect(sheet.getByLabel('Valor no pedido #1 em BRL')).toHaveValue('100,00');
  await expect(sheet.getByLabel('Valor no pedido #2 em BRL')).toHaveValue('20,00');
  await expect(sheet.getByLabel('Valor no pedido #3 em BRL')).toHaveValue('0,00');
  await expect(sheet.getByText('quita o pedido')).toHaveCount(1);
  await expectAccessible(page, 'receber de um cliente');

  // Quem registra ajusta a divisão: nada no segundo pedido, R$ 20,00 no terceiro.
  await sheet.getByLabel('Valor no pedido #2 em BRL').fill('0');
  await sheet.getByLabel('Valor no pedido #3 em BRL').fill('2000');
  await expect(sheet.getByRole('button', { name: /Registrar R\$\s120,00/ })).toBeEnabled();
  await sheet.getByRole('button', { name: /Registrar R\$\s120,00/ }).click();
  await expect(page.getByText(/R\$\s120,00 recebidos em 2 pedidos\./)).toBeVisible();

  await page.goto(`/pedidos/${orders[0]!.id}`);
  await expect(recordStatus(page, 'Pago')).toBeVisible();
  await page.goto(`/pedidos/${orders[1]!.id}`);
  await expect(recordStatus(page, 'Pendente')).toBeVisible();
  await page.goto(`/pedidos/${orders[2]!.id}`);
  await expect(recordStatus(page, 'Parcialmente pago')).toBeVisible();

  // O cliente continua devendo o que sobrou: R$ 80,00 em dois pedidos.
  await page.goto(`/clientes/${customer.id}`);
  await expect(page.getByText(/R\$\s80,00/).first()).toBeVisible();
});

test('registra a compra pelo total pago e mostra a diferença de centavos', async ({ page }) => {
  await signUp(page, 'Ana', uniqueEmail('total'));
  await createOrganization(page, 'Loja da Ana');
  const product = await post(page, '/products', { name: 'Fone' });
  const customer = await post(page, '/customers', { name: 'João' });
  await post(page, '/orders', {
    customerId: customer.id,
    items: [{ productId: product.id, quantity: 3, unitPriceMinor: '5000' }],
  });
  const cycle = await post(page, '/purchase-cycles', { name: 'Viagem', startsOn: '2026-12-12' });

  await page.goto(`/compras/${cycle.id}`);
  await page.getByRole('button', { name: /Fone/ }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByLabel('Quantidade')).toHaveValue('3');
  await sheet.getByRole('radio', { name: 'Pelo total' }).click();
  await sheet.getByLabel('Total pago em BRL').fill('10000');
  // R$ 100,00 em 3 unidades: R$ 33,33 cada, e o total gravado fica R$ 0,01 a menos.
  await expect(sheet.getByText(/R\$\s33,33 por unidade\./)).toBeVisible();
  await expect(sheet.getByText(/R\$\s0,01 a menos que o digitado/)).toBeVisible();
  await expectAccessible(page, 'compra pelo total');
  await sheet.getByRole('button', { name: 'Registrar compra' }).click();
  await expect(page.getByText('Compra de 3 un. registrada.')).toBeVisible();
});

test('o pedido novo lista os clientes recentes e deixa adicionar vários produtos', async ({
  page,
}) => {
  await signUp(page, 'Ana', uniqueEmail('rapido'));
  await createOrganization(page, 'Loja da Ana');
  const { customer } = await threeOrders(page);
  await post(page, '/customers', { name: 'Aline' });
  // Com preço sugerido o pedido segue; sem preço, o cursor vai ao campo do preço.
  await post(page, '/products', { name: 'Cabo', suggestedPriceMinor: '2000' });
  await post(page, '/products', { name: 'Capa', suggestedPriceMinor: '3000' });

  await page.goto('/pedidos/novo');
  // A busca não vem aberta: a pessoa toca na escolha do cliente.
  await page.getByRole('button', { name: /^Cliente:/ }).click();
  // Quem comprou há pouco vem antes de "Aline", que viria primeiro em ordem alfabética.
  const options = page.getByRole('option');
  await expect(options.first()).toContainText('João');
  await options.first().click();
  await expect(page.getByRole('button', { name: 'Trocar' })).toBeVisible();
  expect(customer.id).toBeTruthy();

  // A busca de produto fecha ao escolher, e a opção diz o que já está no pedido.
  await page.getByRole('button', { name: /^Adicionar produto/ }).click();
  await page.getByRole('option', { name: /Cabo/ }).click();
  await expect(page.getByRole('option')).toHaveCount(0);
  await page.getByRole('button', { name: /^Adicionar produto/ }).click();
  await expect(page.getByRole('option', { name: /Cabo.*1 no pedido/ })).toBeVisible();
  await page.getByRole('option', { name: /Capa/ }).click();
  await expect(page.getByLabel(/^Quantidade de Cabo/)).toBeVisible();
  await expect(page.getByLabel(/^Quantidade de Capa/)).toBeVisible();
});

test('confirma um rascunho direto da lista de atenção do painel', async ({ page }) => {
  await signUp(page, 'Ana', uniqueEmail('atencao'));
  await createOrganization(page, 'Loja da Ana');
  const product = await post(page, '/products', { name: 'Fone' });
  const customer = await post(page, '/customers', { name: 'Maria' });
  await post(page, '/orders', {
    customerId: customer.id,
    items: [{ productId: product.id, quantity: 1, unitPriceMinor: '5000' }],
    draft: true,
  });
  // Um pedido confirmado, para o painel deixar de estar vazio.
  await post(page, '/orders', {
    customerId: customer.id,
    items: [{ productId: product.id, quantity: 1, unitPriceMinor: '5000' }],
  });

  await page.goto('/');
  const attention = page.getByRole('region', { name: 'Para fazer' });
  await attention.getByText('Rascunho para confirmar').click();
  await attention.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByText(/Pedido #1 confirmado\./)).toBeVisible();
  await expect(attention.getByText('Rascunho para confirmar')).toHaveCount(0);
});
