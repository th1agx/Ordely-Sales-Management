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
} from '../support/app.js';

test.beforeEach(async ({ page }) => {
  await signUp(page, 'Ana', uniqueEmail('pedidos'));
  await createOrganization(page, 'Loja da Ana');
});

/** Os valores usam um espaço inquebrável depois do símbolo. */
const money = (value: string) => new RegExp(`R\\$\\s${value.replaceAll('.', '\\.')}`);

test('mantém o campo focado acima do rodapé no celular', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto('/pedidos/novo');
  const notes = page.getByLabel('Observações');
  await expect(notes).toBeVisible();

  for (
    let i = 0;
    i < 40 && !(await notes.evaluate((element) => element === document.activeElement));
    i++
  ) {
    await page.keyboard.press('Tab');
  }
  await expect(notes).toBeFocused();
  const field = await notes.boundingBox();
  const footer = await page.locator('.order-form-footer').boundingBox();
  expect(field).not.toBeNull();
  expect(footer).not.toBeNull();
  expect(field!.y + field!.height).toBeLessThanOrEqual(footer!.y);
});

test('liga os erros de cliente e produto aos controles do pedido', async ({ page }) => {
  await page.goto('/pedidos/novo');
  await page.getByRole('button', { name: 'Confirmar pedido' }).click();
  const customer = page.getByRole('button', { name: /^Cliente:/ });
  await expect(customer).toHaveAttribute('aria-invalid', 'true');
  const customerError = await customer.getAttribute('aria-describedby');
  expect(customerError).toBeTruthy();
  await expect(page.locator(`[id="${customerError}"]`)).toContainText('cliente');

  await post(page, '/customers', { name: 'Cliente de teste' });
  await customer.click();
  await page.keyboard.type('Cliente de teste');
  await page.getByRole('option', { name: 'Cliente de teste' }).click();
  await page.getByRole('button', { name: 'Confirmar pedido' }).click();
  const product = page.getByRole('button', { name: /^Adicionar produto/ });
  await expect(product).toHaveAttribute('aria-invalid', 'true');
  const productError = await product.getAttribute('aria-describedby');
  expect(productError).toBeTruthy();
  await expect(page.locator(`[id="${productError}"]`)).toContainText('produto');

  await post(page, '/products', { name: 'Produto sem preço' });
  await product.click();
  await page.keyboard.type('Produto sem preço');
  await page.getByRole('option', { name: /Produto sem preço/ }).click();
  await page.getByRole('button', { name: 'Confirmar pedido' }).click();
  const price = page.getByLabel('Preço de Produto sem preço em BRL');
  await expect(price).toHaveAttribute('aria-invalid', 'true');
  const priceError = await price.getAttribute('aria-describedby');
  expect(priceError).toBeTruthy();
  await expect(page.locator(`[id="${priceError}"]`)).toContainText('preço');
});

test('cria cliente e produtos novos sem sair da tela do pedido', async ({ page }, info) => {
  let taps = 0;
  let keys = 0;
  const tap = async (locator: ReturnType<Page['getByRole']>) => {
    await locator.click();
    taps += 1;
  };
  const type = async (text: string) => {
    await page.keyboard.type(text);
    keys += text.length;
  };
  const createOption = (name: string) => page.getByRole('option', { name: `Criar “${name}”` });

  const sheet = page.getByRole('dialog');

  await page.goto('/pedidos/novo');
  // Nenhum campo vem aberto nem com o cursor: a pessoa toca no que quer preencher.
  await expect(page.getByRole('combobox', { name: 'Cliente' })).toBeHidden();
  await tap(page.getByRole('button', { name: /^Cliente:/ }));
  await expectAccessible(page, 'pedido novo, escolha do cliente');
  await type('Carla Souza');
  await tap(createOption('Carla Souza'));
  // Criar abre o cadastro completo numa folha, já com o nome.
  await expect(sheet.getByLabel('Nome')).toHaveValue('Carla Souza');
  await expectAccessible(page, 'pedido novo, cadastro do cliente');
  // O documento é obrigatório e ganha a máscara enquanto se digita.
  await tap(sheet.getByLabel('CPF ou CNPJ'));
  await type('52998224725');
  await expect(sheet.getByLabel('CPF ou CNPJ')).toHaveValue('529.982.247-25');
  await tap(sheet.getByRole('button', { name: 'Salvar cliente' }));
  await expect(page.getByRole('button', { name: 'Trocar' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar Carla Souza' })).toBeVisible();

  for (const [name, price] of [
    ['Mouse sem fio', '8990'],
    ['Teclado USB', '12990'],
  ] as const) {
    await tap(page.getByRole('button', { name: /^Adicionar produto/ }));
    await type(name);
    await tap(createOption(name));
    await expect(sheet.getByLabel('Nome')).toHaveValue(name);
    await tap(sheet.getByRole('button', { name: 'Salvar', exact: true }));
    // Escolher um produto não leva o cursor a outro campo: quem vende decide o próximo.
    await tap(page.getByLabel(`Preço de ${name} em BRL`));
    await type(price);
  }
  await expect(page.getByText(money('219,80')).first()).toBeVisible();
  await expectAccessible(page, 'pedido novo preenchido');
  await tap(page.getByRole('button', { name: 'Confirmar pedido' }));

  await expect(page.getByRole('heading', { name: 'Pedido #1' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Carla Souza', exact: true })).toBeVisible();
  await expect(page.getByText('Pedido #1 salvo.')).toBeVisible();
  await expect(page.getByText('Aguardando compra')).toBeVisible();
  await expectAccessible(page, 'detalhe do pedido');

  // Estimativa para uma pessoa no celular: 2,45 s por toque e 0,4 s por letra (ROADMAP, E4).
  const seconds = taps * 2.45 + keys * 0.4;
  info.annotations.push({
    type: 'tempo estimado',
    description: `${seconds.toFixed(1)} s (${taps} toques, ${keys} letras)`,
  });
  // Um toque a mais que isto é uma regressão do fluxo rápido. Desde 05/12/2026, abrir a busca
  // do cliente, informar o CPF e salvar cada cadastro novo na folha são toques à parte. Desde
  // 08/12/2026, o preço de cada produto novo também é um toque: o cursor não vai sozinho.
  expect(taps).toBeLessThanOrEqual(13);
});

test('recebe, edita, envia a proposta, estorna e cancela', async ({ page }) => {
  // Passa por nove telas com exame de acessibilidade: perto do limite padrão na máquina da CI.
  test.setTimeout(90_000);
  const customer = await post(page, '/customers', { name: 'João Silva', whatsapp: '45999887766' });
  const product = await post(page, '/products', { name: 'Fone', suggestedPriceMinor: '10000' });
  const order = await post(page, '/orders', {
    customerId: customer.id,
    items: [{ productId: product.id, quantity: 2, unitPriceMinor: '10000' }],
  });
  const sheet = page.getByRole('dialog');
  await page.goto(`/pedidos/${order.id}`);

  await page.getByRole('button', { name: 'Registrar pagamento' }).click();
  await expect(sheet.getByLabel('Valor em BRL')).toHaveValue('200,00');
  await expectAccessible(page, 'registrar pagamento');
  // O calendário abre dentro do painel, e Esc fecha só ele.
  await sheet.getByRole('button', { name: /^Data:/ }).click();
  await expect(page.getByRole('grid')).toBeVisible();
  await expectAccessible(page, 'calendário');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('grid')).toHaveCount(0);
  await sheet.getByRole('radio', { name: 'Dinheiro' }).click();
  await sheet.getByLabel('Valor em BRL').fill('5000');
  await sheet.getByRole('button', { name: 'Registrar pagamento' }).click();
  await expect(page.getByText('Parcialmente pago')).toBeVisible();
  await expect(page.getByText(money('150,00')).first()).toBeVisible();

  await page.getByRole('button', { name: 'Ações', exact: true }).click();
  await expectAccessible(page, 'menu de ações');
  await page.getByRole('menuitem', { name: 'Enviar proposta' }).click();
  await expect(sheet.getByLabel('Texto da mensagem')).toHaveValue(/Olá, João\. Pedido #1/);
  await expect(sheet.getByRole('link', { name: 'Abrir WhatsApp' })).toHaveAttribute(
    'href',
    /^https:\/\/wa\.me\/5545999887766\?text=/,
  );
  await expectAccessible(page, 'enviar proposta');
  await page.keyboard.press('Escape');

  await chooseAction(page, 'Editar');
  await expect(page.getByRole('heading', { name: 'Editar pedido #1' })).toBeVisible();
  await expectAccessible(page, 'editar pedido');
  // O botão de voltar é um só, e pergunta antes de perder o que mudou.
  await page.getByLabel('Observações').fill('Entregar à tarde');
  await page.getByRole('button', { name: 'Voltar para o pedido #1' }).click();
  await expectAccessible(page, 'descartar alterações');
  await confirmAction(page, 'Continuar editando');
  await page.getByLabel('Preço de Fone em BRL').fill('1000');
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByRole('alert').getByText(/abaixo do valor já pago/)).toBeVisible();
  await page.getByLabel('Preço de Fone em BRL').fill('12000');
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByText('Pedido atualizado.')).toBeVisible();
  await expect(page.getByText(/preço de R\$\s100,00 para R\$\s120,00/)).toBeVisible();

  // Quanto o cliente deve aparece no cadastro dele, com o texto pronto.
  await page.goto('/clientes');
  await page.getByRole('button', { name: /João Silva/ }).click();
  await expect(page.getByRole('heading', { name: 'João Silva' })).toBeVisible();
  await expect(page.getByText(money('190,00')).first()).toBeVisible();
  await expectAccessible(page, 'ficha do cliente');
  await chooseAction(page, 'Enviar saldo');
  await expect(page.getByLabel('Texto da mensagem')).toHaveValue(/Saldo total: R\$\s190,00/);

  await page.goto(`/pedidos/${order.id}`);
  await page.getByRole('button', { name: 'Estornar' }).click();
  await sheet.getByLabel('Valor devolvido em BRL').fill('1000');
  await sheet.getByRole('button', { name: 'Registrar estorno' }).click();
  await expect(page.getByText('Estorno registrado.')).toBeVisible();

  await chooseAction(page, 'Cancelar pedido');
  await sheet.getByRole('button', { name: 'Cancelar pedido' }).click();
  await expect(sheet.getByText('Escolha o que fazer com o valor pago.')).toBeVisible();
  await expectAccessible(page, 'cancelar pedido');
  await sheet.getByRole('radio', { name: /^Estornar R\$/ }).check();
  await sheet.getByRole('button', { name: 'Cancelar pedido' }).click();
  await expect(page.getByText('Estornado', { exact: true })).toBeVisible();

  await page.goto('/pedidos');
  await expect(page.getByRole('button', { name: /João Silva/ })).toBeVisible();
  await expectAccessible(page, 'lista de pedidos');
  // Um só caminho visível para o pedido novo: no topo da tela ou, no celular, na barra.
  await expect(
    page.getByRole('link', { name: 'Novo pedido' }).filter({ visible: true }),
  ).toHaveCount(1);
  // As etapas são abas; a de quem deve depois de receber a mercadoria está vazia.
  // O nome de cada aba leva a contagem.
  await page.getByRole('button', { name: /^A receber \d+$/ }).click();
  await expect(page.getByText('Nenhum pedido entregue com saldo.')).toBeVisible();
  await page.getByRole('button', { name: /^Cancelados \d+$/ }).click();
  await expect(page.getByRole('button', { name: /João Silva/ })).toBeVisible();
  await page.getByRole('searchbox').fill('maria');
  await expect(page.getByText('Nenhum pedido com esses filtros.')).toBeVisible();
});

test('salva um rascunho e confirma depois', async ({ page }) => {
  const customer = await post(page, '/customers', { name: 'Maria' });
  await post(page, '/products', { name: 'Relógio', suggestedPriceMinor: '5000' });
  await page.goto('/pedidos/novo');
  await page.getByRole('button', { name: /^Cliente:/ }).click();
  await page.getByRole('option', { name: /Maria/ }).click();
  await page.getByRole('button', { name: /^Adicionar produto/ }).click();
  await page.getByRole('option', { name: /Relógio/ }).click();
  await page.getByRole('button', { name: 'Salvar rascunho' }).click();
  await expect(page.getByText('Rascunho #1 salvo.')).toBeVisible();
  expect(customer.id).toBeTruthy();
  await page.getByRole('button', { name: 'Confirmar pedido' }).click();
  await expect(page.getByText('Pedido confirmado.', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Registrar pagamento' })).toBeVisible();
});
