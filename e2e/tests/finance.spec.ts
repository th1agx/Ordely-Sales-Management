import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import {
  createOrganization,
  expectAccessible,
  post,
  signUp,
  test,
  uniqueEmail,
} from '../support/app.js';

test('mostra o dinheiro do mês, quem deve e o que está em mãos', async ({ page }) => {
  // Percorre sete telas e examina cada uma nos dois temas: perto dos 30 s do limite padrão.
  test.slow();
  await signUp(page, 'Ana', uniqueEmail('financeiro'));
  await createOrganization(page, 'Loja da Ana');

  await page.goto('/financeiro');
  await expect(page.getByText('Nenhum dinheiro entrou ou saiu neste mês.')).toBeVisible();
  await expect(page.getByText('Ninguém está devendo.')).toBeVisible();
  await expectAccessible(page, 'financeiro vazio');
  await page.goto('/estoque');
  await expect(
    page.getByText(/Compras avulsas, sobras e unidades aguardando entrega/),
  ).toBeVisible();
  await expectAccessible(page, 'estoque vazio');

  const product = await post(page, '/products', { name: 'Fone' });
  const customer = await post(page, '/customers', { name: 'João' });
  const order = await post(page, '/orders', {
    customerId: customer.id,
    items: [{ productId: product.id, quantity: 2, unitPriceMinor: '10000' }],
    advance: { amountMinor: '5000', method: 'pix' },
  });
  const cycle = await post(page, '/purchase-cycles', { name: 'Viagem', startsOn: '2026-12-12' });
  await post(page, `/purchase-cycles/${cycle.id}/purchases`, {
    productId: product.id,
    quantity: 3,
    unitCost: { amountMinor: '3000', currency: 'BRL' },
  });

  await page.goto('/estoque');
  await expect(page.getByRole('row', { name: 'Fone', exact: true })).toContainText('3');
  await page.getByRole('button', { name: 'Detalhes de Fone' }).click();
  const details = page.getByRole('row', { name: 'Compras e pedidos de Fone' });
  await expect(details).toContainText('Sobra: 1 disponível');
  await expect(details).toContainText('Para entregar: 2');
  await expectAccessible(page, 'estoque');
  await page.getByRole('button', { name: /^Para entregar/ }).click();
  await details.getByRole('link', { name: /João #1/ }).click();
  await expect(page).toHaveURL(/\/pedidos\/1$/);

  await page.goto('/financeiro');
  const month = page.getByRole('region', { name: 'Composição do mês' });
  await expect(month).toContainText(/Recebido de pedidos\s*R\$\s50,00/);
  await expect(month).toContainText(/Compras\s*R\$\s90,00/);
  const owed = page.getByRole('region', { name: 'A receber por cliente' });
  await expect(owed.getByRole('link', { name: /João.*R\$\s150,00/ })).toBeVisible();
  const movements = page.getByRole('list', { name: 'Movimentos' });
  await expect(movements.getByRole('listitem')).toHaveCount(2);
  await expectAccessible(page, 'financeiro');
  await page.getByRole('button', { name: /^Saídas/ }).click();
  await expect(movements.getByRole('listitem')).toHaveCount(1);
  await expect(movements).toContainText('3 un. · Viagem');

  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar movimentos' }).click(),
  ]);
  // A planilha não é comprimida: o texto das células aparece no arquivo.
  const sheet = await readFile((await file.path())!, 'utf8');
  for (const text of ['3 un. · Viagem', '<v>-90.00</v>', 'Pedido #1 · Pix', '<v>50.00</v>']) {
    expect(sheet).toContain(text);
  }

  await page.goto('/');
  const result = page.getByRole('region', { name: 'Resultado dos últimos seis meses' });
  // A tabela dos meses fica a um clique, abaixo do gráfico.
  await result.getByText('Ver os números dos seis meses').click();
  await expect(result.getByRole('row', { name: /^Vendas/ })).toContainText(/R\$\s200,00/);
  await expect(result.getByRole('row', { name: /^Recebido/ })).toContainText(/R\$\s50,00/);
  const products = page.getByRole('region', { name: 'Produtos mais vendidos' });
  await expect(products.getByRole('listitem')).toContainText(/Fone\s*R\$\s200,00\s*2 un\./);
  const customers = page.getByRole('region', { name: 'Melhores clientes' });
  await expect(customers.getByRole('link', { name: /João.*R\$\s200,00.*1 pedido/ })).toBeVisible();
  const owes = page.getByRole('region', { name: 'A receber', exact: true });
  await expect(owes.getByRole('list', { name: 'A receber por idade' })).toContainText(
    /Até 7 dias\s*·\s*1 pedido\s*R\$\s150,00/,
  );
  await expectAccessible(page, 'painel com a análise');

  // Mais movimentos do que cabem numa página.
  for (let payment = 0; payment < 15; payment += 1) {
    await post(page, `/orders/${order.id}/payments`, { amountMinor: '100', method: 'cash' });
  }
  await page.goto('/financeiro');
  const pages = page.getByRole('navigation', { name: 'Páginas de movimentos' });
  await expect(pages).toContainText('Página 1 de 2');
  await expect(movements.getByRole('listitem')).toHaveCount(15);
  await expect(pages.getByRole('button', { name: 'Anterior' })).toBeDisabled();
  await expectAccessible(page, 'financeiro com páginas');
  await pages.getByRole('button', { name: 'Próxima' }).click();
  await expect(pages).toContainText('Página 2 de 2');
  await expect(movements.getByRole('listitem')).toHaveCount(2);

  // O endereço antigo das sobras leva ao estoque.
  await page.goto('/compras/sobras');
  await expect(page).toHaveURL(/\/estoque$/);
});
