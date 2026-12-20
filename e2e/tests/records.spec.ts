import { expect } from '@playwright/test';
import {
  createOrganization,
  expectAccessible,
  post,
  signUp,
  test,
  uniqueEmail,
  chooseAction,
} from '../support/app.js';

/** Um quadrado laranja de 4 × 4. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEklEQVR4nGP43+r7HxkzkC4AAPxPLQFO6903AAAAAElFTkSuQmCC',
  'base64',
);

test('a lista de clientes continua disponível quando as contagens falham', async ({ page }) => {
  await signUp(page, 'Ana', uniqueEmail('clientes-contagem'));
  await createOrganization(page, 'Loja da Ana');
  await post(page, '/customers', { name: 'João', whatsapp: '45999887766' });

  let fail = true;
  await page.route('**/api/v1/customers?**', async (route) => {
    if (fail && new URL(route.request().url()).searchParams.get('limit') === '1') {
      await route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
    } else {
      await route.continue();
    }
  });
  await page.goto('/clientes');
  await expect(page.getByRole('alert').filter({ hasText: 'contagens de clientes' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Clientes' })).toContainText('João');
  fail = false;
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'contagens de clientes' })).toHaveCount(0);
});

test('parte de uma ficha para o próximo passo', async ({ page }, info) => {
  await signUp(page, 'Ana', uniqueEmail('fichas'));
  await createOrganization(page, 'Loja da Ana');
  const product = await post(page, '/products', { name: 'Fone', suggestedPriceMinor: '10000' });
  const customer = await post(page, '/customers', { name: 'João', whatsapp: '45999887766' });
  const order = await post(page, '/orders', {
    customerId: customer.id,
    items: [{ productId: product.id, quantity: 2, unitPriceMinor: '10000' }],
  });
  const cycle = await post(page, '/purchase-cycles', { name: 'Viagem', startsOn: '2026-12-12' });
  await post(page, `/purchase-cycles/${cycle.id}/purchases`, {
    productId: product.id,
    quantity: 1,
    unitCost: { amountMinor: '4000', currency: 'BRL' },
  });
  const sheet = page.getByRole('dialog');

  await page.goto(`/pedidos/${order.id}`);
  await expect(page.getByRole('list', { name: 'Etapas do pedido' })).toContainText('1 de 2 un.');
  await page.getByRole('button', { name: 'Anotar' }).click();
  await sheet.getByLabel('Anotação').fill('Prefere o preto');
  await expectAccessible(page, 'anotar no histórico');
  await sheet.getByRole('button', { name: 'Registrar anotação' }).click();
  await expect(page.getByText('Anotação: Prefere o preto')).toBeVisible();
  await expectAccessible(page, 'ficha do pedido');

  // Duplicar abre o pedido novo já preenchido.
  await chooseAction(page, 'Duplicar');
  await expect(page.getByRole('heading', { name: 'Novo pedido' })).toBeVisible();
  await expect(page.getByLabel('Preço de Fone em BRL')).toHaveValue('100,00');

  await page.goto(`/produtos/${product.id}`);
  await expect(page.getByRole('link', { name: /João #1/ })).toBeVisible();
  await page.getByLabel('Arquivo da foto').setInputFiles({
    name: 'fone.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  await expect(page.getByText('Foto atualizada.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Trocar foto' })).toBeVisible();
  await expectAccessible(page, 'ficha do produto com movimento');
  await page.getByRole('link', { name: 'Novo pedido com ele' }).click();
  await expect(page.getByLabel('Preço de Fone em BRL')).toHaveValue('100,00');

  await page.goto(`/clientes/${customer.id}`);
  await expect(page.getByRole('link', { name: /^Pedido #1 / })).toBeVisible();
  // O da ficha, que já leva o cliente; o do menu lateral abre um pedido em branco.
  await page
    .getByRole('main')
    .getByRole('link', { name: 'Novo pedido' })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page.getByRole('button', { name: 'Trocar' })).toBeVisible();

  await page.goto(`/compras/${cycle.id}`);
  // No celular, as outras visões abrem em folhas, pelo menu.
  const phone = info.project.name === 'celular';
  if (phone) await chooseAction(page, 'Pedidos na lista');
  else await page.getByRole('button', { name: 'Pedidos', exact: true }).click();
  await expect(page.getByRole('link', { name: '#1 João' })).toBeVisible();
  await expectAccessible(page, 'pedidos na lista');
  if (phone) await page.keyboard.press('Escape');
  if (phone) await chooseAction(page, 'Compras feitas');
  else await page.getByRole('button', { name: 'Compras feitas' }).click();
  await page.getByRole('button', { name: 'Corrigir a compra de Fone' }).click();
  await expect(sheet.getByText('Corrigir compra')).toBeVisible();
  await page.keyboard.press('Escape');
  await chooseAction(page, 'Compartilhar');
  await expect(sheet.getByLabel('Texto da mensagem')).toHaveValue(/falta comprar\s+1x Fone/);
});
