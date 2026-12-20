import { readFile } from 'node:fs/promises';
import { type Page, expect } from '@playwright/test';
import {
  confirmAction,
  createOrganization,
  expectAccessible,
  post,
  signUp,
  test,
  uniqueEmail,
  chooseAction,
  expectNoAction,
} from '../support/app.js';

test.beforeEach(async ({ page }) => {
  await signUp(page, 'Ana', uniqueEmail('compras'));
  await createOrganization(page, 'Loja da Ana');
});

/** O exemplo do PRODUCT §6.6: João 2, Maria 1 e Pedro 3, nesta ordem. */
async function seed(page: Page) {
  const product = await post(page, '/products', { name: 'Fone', suggestedPriceMinor: '9000' });
  const orders: string[] = [];
  for (const [name, quantity] of [
    ['João', 2],
    ['Maria', 1],
    ['Pedro', 3],
  ] as const) {
    const customer = await post(page, '/customers', { name });
    const order = await post(page, '/orders', {
      customerId: customer.id,
      items: [{ productId: product.id, quantity, unitPriceMinor: '9000' }],
    });
    orders.push(order.id);
  }
  return { product, orders };
}

test('do pedido à lista, da compra de volta ao pedido e até a entrega', async ({ page }) => {
  const { orders } = await seed(page);
  const sheet = page.getByRole('dialog');

  await page.goto('/compras');
  await expect(page.getByText('Montar a primeira lista')).toBeVisible();
  await page.getByRole('link', { name: 'Nova lista' }).click();
  await expect(page.getByRole('checkbox', { name: /Pedro #3/ })).toBeChecked();
  await expectAccessible(page, 'nova lista');
  await page.getByLabel('Nome da lista').fill('Viagem 12/12');
  await page.getByRole('button', { name: 'Criar lista' }).click();

  const row = page.getByRole('button', { name: /Fone/ });
  await expect(row).toContainText('João 2, Maria 1, Pedro 3');
  // DESIGN §4: o primeiro produto começa antes da metade da tela.
  const box = await row.boundingBox();
  expect(box!.y).toBeLessThan(page.viewportSize()!.height / 2);
  await expectAccessible(page, 'lista de compras');

  await row.click();
  await expect(sheet.getByLabel('Quantidade')).toHaveValue('6');
  await sheet.getByLabel('Quantidade').fill('5');
  await sheet.getByLabel('Custo de cada unidade em BRL').fill('5000');
  await expect(sheet.getByRole('status')).toContainText('recebe 2, faltará 1');
  await expectAccessible(page, 'registrar compra');
  await sheet.getByRole('button', { name: 'Registrar compra' }).click();
  await expect(page.getByText('Compra de 5 un. registrada.')).toBeVisible();
  await expect(row).toContainText('Pedro 1');

  // Com a quantidade que falta e o último custo preenchidos, comprar o resto são dois toques:
  // abrir o produto e registrar (o limite é de três depois de abrir).
  await row.click();
  await expect(sheet.getByLabel('Quantidade')).toHaveValue('1');
  await expect(sheet.getByLabel('Custo de cada unidade em BRL')).toHaveValue('50,00');
  await sheet.getByRole('button', { name: 'Registrar compra' }).click();
  await expect(page.getByText('Não falta comprar nada nesta lista.')).toBeVisible();

  const download = page.waitForEvent('download');
  await chooseAction(page, 'Exportar planilha');
  const file = await download;
  expect(file.suggestedFilename()).toBe('Viagem-12-12.xlsx');
  // A planilha não é comprimida: o texto das células aparece no arquivo.
  expect(await readFile(await file.path(), 'utf8')).toContain('Sem categoria');

  await page.goto(`/pedidos/${orders[2]}`);
  await expect(page.getByText('Pronto para entrega')).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar entrega' }).click();
  await sheet.getByRole('button', { name: 'Diminuir Entregar de Fone' }).click();
  await expectAccessible(page, 'confirmar entrega');
  await sheet.getByRole('button', { name: 'Entregar 2 un.' }).click();
  await expect(page.getByText('2 de 3 entregues')).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar entrega' }).click();
  await sheet.getByRole('button', { name: 'Entregar 1 un.' }).click();
  await expect(page.getByText('Entregue', { exact: true })).toBeVisible();
  await expectNoAction(page, 'Cancelar pedido');
  await expectAccessible(page, 'pedido entregue');
  await page.getByRole('button', { name: 'Desfazer' }).last().click();
  await confirmAction(page, 'Desfazer entrega');
  await expect(page.getByText('2 de 3 entregues')).toBeVisible();
});

test('remaneja, marca indisponível, imprime e fecha a lista', async ({ page }) => {
  const { product } = await seed(page);
  const cycle = await post(page, '/purchase-cycles', { name: 'Viagem', startsOn: '2026-12-12' });
  await post(page, `/purchase-cycles/${cycle.id}/purchases`, {
    productId: product.id,
    quantity: 3,
    unitCost: { amountMinor: '5000', currency: 'BRL' },
  });
  const sheet = page.getByRole('dialog');
  await page.goto(`/compras/${cycle.id}`);
  const row = page.getByRole('button', { name: /Fone/ });

  await row.click();
  await sheet.getByRole('button', { name: 'Mover' }).first().click();
  await expectAccessible(page, 'mover unidades');
  // Numa etapa interna, o painel troca o "fechar" pelo "voltar": nunca os dois.
  await expect(sheet.getByRole('button', { name: 'Voltar para Fone' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Fechar', exact: true })).toHaveCount(0);
  await sheet.getByRole('combobox', { name: 'Passar para' }).click();
  await expectAccessible(page, 'lista suspensa aberta');
  await page.keyboard.press('Escape');
  await sheet.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByText('Unidades movidas.')).toBeVisible();
  await expect(sheet.getByRole('listitem').filter({ hasText: 'João' }).last()).toContainText(
    '1 de 2 comprado',
  );
  await sheet.getByRole('button', { name: 'Marcar como indisponível' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Não falta comprar nada nesta lista.')).toBeVisible();
  await page.getByRole('button', { name: /^Indisponíveis/ }).click();
  await row.click();
  await sheet.getByRole('button', { name: 'Voltou a estar disponível' }).click();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: /^Falta comprar/ }).click();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.print-list')).toContainText('Viagem');
  await expect(page.locator('.print-list')).toContainText('Fone');
  await expect(row).toBeHidden();
  await page.emulateMedia({ media: 'screen' });

  await chooseAction(page, 'Fechar lista');
  await expectAccessible(page, 'confirmar fechamento');
  const closing = page.waitForEvent('download');
  await confirmAction(page, 'Fechar lista');
  expect((await closing).suggestedFilename()).toBe('Relatorio-Viagem.xlsx');
  await expect(page.getByText('Lista fechada.')).toBeVisible();
  const again = page.waitForEvent('download');
  await chooseAction(page, 'Baixar relatório');
  expect((await again).suggestedFilename()).toBe('Relatorio-Viagem.xlsx');
  await expectNoAction(page, 'Comprar outro produto');
  await expectAccessible(page, 'lista fechada');
});

test('guarda o que já existia como sobra e usa nos pedidos', async ({ page }) => {
  const product = await post(page, '/products', { name: 'Relógio' });
  const sheet = page.getByRole('dialog');
  await page.goto('/estoque');
  await page.getByRole('button', { name: 'Compra avulsa' }).click();
  await sheet.getByRole('button', { name: /^Adicionar produto/ }).click();
  await page.getByRole('option', { name: /Relógio/ }).click();
  await sheet.getByLabel('Quantidade').fill('4');
  await sheet.getByLabel('Custo de cada unidade em BRL').fill('3000');
  await expectAccessible(page, 'compra avulsa');
  await sheet.getByRole('button', { name: 'Registrar compra' }).click();
  await page.getByRole('button', { name: 'Detalhes de Relógio' }).click();
  await expect(page.getByText('4 disponíveis')).toBeVisible();

  const customer = await post(page, '/customers', { name: 'Carla' });
  const order = await post(page, '/orders', {
    customerId: customer.id,
    items: [{ productId: product.id, quantity: 2, unitPriceMinor: '5000' }],
  });
  await page.goto(`/pedidos/${order.id}`);
  await expect(page.getByText('Há 2 unidades de sobra')).toBeVisible();
  await page.getByRole('button', { name: 'Usar sobra' }).click();
  await expect(page.getByText('Pronto para entrega')).toBeVisible();
  await page.getByRole('button', { name: 'Liberar unidades de Relógio' }).click();
  await expectAccessible(page, 'liberar unidades');
  await sheet.getByRole('button', { name: 'Liberar 2 un.' }).click();
  await expect(page.getByText('Aguardando compra')).toBeVisible();

  await page.goto('/estoque');
  await page.getByRole('button', { name: 'Detalhes de Relógio' }).click();
  await expectAccessible(page, 'estoque com sobra');
  await page.getByRole('button', { name: 'Alocar' }).click();
  await expect(page.getByText('2 disponíveis')).toBeVisible();
  await page.getByRole('button', { name: 'Dar baixa' }).click();
  await sheet.getByLabel('Motivo').fill('Quebrou no transporte');
  await expectAccessible(page, 'dar baixa');
  await sheet.getByRole('button', { name: 'Registrar baixa' }).click();
  await expect(page.getByText('1 disponível')).toBeVisible();
});

test('no celular, nome longo e avisos não tiram o primeiro produto da metade de cima', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'DESIGN §4 vale para o celular.');
  await page.setViewportSize({ width: 390, height: 844 });
  const customer = await post(page, '/customers', { name: 'João' });
  const order = async (name: string, category: string) => {
    const { id: categoryId } = await post(page, '/categories', { name: category });
    const product = await post(page, '/products', {
      name,
      categoryId,
      estimatedCost: { amountMinor: '250000', currency: 'BRL' },
    });
    await post(page, '/orders', {
      customerId: customer.id,
      items: [{ productId: product.id, quantity: 9, unitPriceMinor: '300000' }],
    });
  };
  await order('Fone', 'Eletrônicos');
  await order('Garrafa', 'Acessórios');
  const cycle = await post(page, '/purchase-cycles', {
    name: 'Paraguai, segunda viagem de dezembro',
    startsOn: '2026-12-12',
  });
  // Confirmado depois da lista: aparece o aviso de pedido fora dela.
  await order('Capa', 'Capas');

  await page.goto(`/compras/${cycle.id}`);
  await expect(page.getByRole('button', { name: 'Adicionar pedidos' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Categoria' })).toBeVisible();
  const box = await page.getByRole('button', { name: /Garrafa/ }).boundingBox();
  expect(box!.y).toBeLessThan(page.viewportSize()!.height / 2);
  // O "≈" fica junto do valor.
  const estimate = page.getByRole('definition').filter({ hasText: '≈' });
  expect((await estimate.boundingBox())!.height).toBeLessThan(30);
  await expectAccessible(page, 'lista de compras no celular');
});

test('registra várias compras de uma vez, sem perder o que foi digitado', async ({ page }) => {
  const customer = await post(page, '/customers', { name: 'João' });
  const items = [];
  for (const [name, quantity, amountMinor] of [
    ['Fone', 2, '4000'],
    ['Relógio', 3, '2000'],
    ['Capa', 1, null],
  ] as const) {
    const estimatedCost = amountMinor ? { amountMinor, currency: 'BRL' } : null;
    const product = await post(page, '/products', { name, estimatedCost });
    items.push({ productId: product.id, quantity, unitPriceMinor: '9000' });
  }
  await post(page, '/orders', { customerId: customer.id, items });
  const cycle = await post(page, '/purchase-cycles', { name: 'Viagem', startsOn: '2026-12-12' });
  const sheet = page.getByRole('dialog');
  const line = (name: string) => sheet.getByRole('group', { name });
  const quantity = (name: string) => line(name).getByLabel('Quantidade');
  const cost = (name: string) => line(name).getByLabel('Custo de cada unidade em BRL');

  await page.goto(`/compras/${cycle.id}`);
  await chooseAction(page, 'Registrar várias compras');
  // Todo campo de quantidade começa vazio, e o custo vem com o estimado.
  await expect(quantity('Fone')).toHaveValue('');
  await expect(cost('Fone')).toHaveValue('40,00');
  await quantity('Fone').fill('2');
  await expect(line('Fone')).toContainText('Recebem: João 2');

  await sheet.getByRole('button', { name: 'Fechar' }).click();
  await chooseAction(page, 'Registrar várias compras');
  await expect(quantity('Fone')).toHaveValue('2');
  await expect(sheet.getByText('Voltamos ao que você tinha digitado.')).toBeVisible();

  // Sem custo numa linha, nada é gravado.
  await quantity('Capa').fill('1');
  await quantity('Relógio').fill('4');
  await expect(line('Relógio')).toContainText('Recebem: João 3 · 1 vira sobra');
  await sheet.getByRole('button', { name: 'Registrar 3 compras' }).click();
  await expect(line('Capa').getByRole('alert')).toHaveText('Informe o custo de cada unidade.');
  await cost('Capa').fill('1000');
  await cost('Fone').fill('4100');
  await expectAccessible(page, 'várias compras');
  await sheet.getByRole('button', { name: 'Registrar 3 compras' }).click();

  await expect(page.getByText('3 compras registradas.')).toBeVisible();
  await expect(page.getByText('Não falta comprar nada nesta lista.')).toBeVisible();
  await expectNoAction(page, 'Registrar várias compras');
});
