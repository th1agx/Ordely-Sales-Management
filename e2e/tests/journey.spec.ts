import { expect } from '@playwright/test';
import {
  choose,
  confirmAction,
  createOrganization,
  expectAccessible,
  recordStatus,
  signUp,
  test,
  uniqueEmail,
  chooseAction,
} from '../support/app.js';

/**
 * Os casos de uso do PRODUCT §7 (UC1 a UC10) numa jornada só, pelas telas, como uma pessoa
 * faria numa semana de trabalho. UC11 e UC12 estão nos testes de pedidos e de contas.
 */
test('do primeiro pedido ao pedido pago, com compra, entrega e cancelamento', async ({ page }) => {
  // Uma semana de uso numa execução só.
  test.setTimeout(90_000);
  // Falha se alguma tela esbarrar na política de segurança de conteúdo.
  const blocked: string[] = [];
  page.on('console', (message) => {
    if (/content security policy/i.test(message.text())) blocked.push(message.text());
  });
  await signUp(page, 'Ana', uniqueEmail('jornada'));
  await createOrganization(page, 'Loja da Ana');
  const sheet = page.getByRole('dialog');
  await expect(page.getByText('O painel começa a falar quando houver pedidos.')).toBeVisible();
  await expectAccessible(page, 'painel vazio');

  // CPFs válidos e diferentes: o documento é obrigatório e não se repete na loja.
  const documents: Record<string, string> = {
    João: '529.982.247-25',
    Maria: '111.444.777-35',
    Pedro: '123.456.789-09',
  };

  async function newOrder(customer: string, quantity: number, price: string, advance?: string) {
    await page.goto('/pedidos/novo');
    // Nenhum campo vem aberto: a pessoa escolhe por onde começar.
    await expect(page.getByRole('combobox', { name: 'Cliente' })).toBeHidden();
    await page.getByRole('button', { name: /^Cliente:/ }).click();
    await page.keyboard.type(customer);
    await page.getByRole('option', { name: `Criar “${customer}”` }).click();
    // Criar abre o cadastro completo, já com o nome digitado.
    await expect(sheet.getByLabel('Nome')).toHaveValue(customer);
    await sheet.getByLabel('CPF ou CNPJ').fill(documents[customer]!);
    await sheet.getByRole('button', { name: 'Salvar cliente' }).click();
    await expect(page.getByRole('button', { name: 'Trocar' })).toBeVisible();
    await page.getByRole('button', { name: /^Adicionar produto/ }).click();
    await page.keyboard.type('Fone');
    const existing = page.getByRole('option', { name: /^Fone/ });
    const create = page.getByRole('option', { name: 'Criar “Fone”' });
    await expect(existing.or(create).first()).toBeVisible();
    const creating = (await existing.count()) === 0;
    await (creating ? create : existing.first()).click();
    if (creating) await sheet.getByRole('button', { name: 'Salvar', exact: true }).click();
    await page.getByLabel('Preço de Fone em BRL').fill(price);
    for (let i = 1; i < quantity; i += 1) {
      await page.getByRole('button', { name: 'Aumentar Quantidade de Fone' }).click();
    }
    if (advance) {
      await page.getByText('Registrar adiantamento').click();
      await page.getByLabel('Adiantamento em BRL').fill(advance);
    }
    await page.getByRole('button', { name: 'Confirmar pedido' }).click();
    await expect(page.getByRole('heading', { name: /^Pedido #\d+$/ })).toBeVisible();
    await expect(page.getByRole('link', { name: customer, exact: true })).toBeVisible();
    return page.url();
  }

  // UC1 e UC2: pedido com cliente e produto novos, e adiantamento.
  const joao = await newOrder('João', 2, '10000', '5000');
  await expect(page.getByText('Parcialmente pago')).toBeVisible();
  await newOrder('Maria', 1, '10000');
  const pedro = await newOrder('Pedro', 2, '10000', '4000');

  // UC3: abrir o ciclo de compra.
  await page.goto('/compras/nova');
  await page.getByRole('button', { name: 'Criar lista' }).click();
  const row = page.getByRole('button', { name: /Fone/ });
  await expect(row).toContainText('João 2, Maria 1, Pedro 2');

  // UC4: compra parcial, com a pendência visível.
  await row.click();
  await sheet.getByLabel('Quantidade').fill('3');
  await sheet.getByLabel('Custo de cada unidade em BRL').fill('4000');
  await sheet.getByRole('button', { name: 'Registrar compra' }).click();
  await expect(row).toContainText('Pedro 2');

  // UC5: priorizar Pedro, que pagou.
  await row.click();
  const maria = sheet.getByRole('listitem').filter({ hasText: 'Maria' }).last();
  await maria.getByRole('button', { name: 'Mover' }).click();
  await choose(sheet, 'Passar para', 'Pedro #3 (espera 2)');
  await sheet.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByText('Unidades movidas.')).toBeVisible();

  // UC6: o que falta fica indisponível.
  await sheet.getByRole('button', { name: 'Marcar como indisponível' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/');
  const attention = page.getByRole('region', { name: 'Para fazer' });
  // Cada assunto é uma linha que se abre nos itens.
  await attention.getByText('Produto indisponível').click();
  await attention.getByText('Pronto para entrega', { exact: true }).click();
  await expect(attention.getByRole('link', { name: /Fone.*Ver lista/ })).toBeVisible();
  await expect(attention.getByRole('link', { name: /João #1.*Entregar/ })).toBeVisible();
  await expectAccessible(page, 'painel com pendências');

  // UC7: fechar o ciclo libera a pendência para o próximo.
  await attention.getByRole('link', { name: /Fone.*Ver lista/ }).click();
  await chooseAction(page, 'Fechar lista');
  await confirmAction(page, 'Fechar lista');
  await expect(page.getByText('Lista fechada.')).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('link', { name: /^Comprar.*sem lista/ })).toBeVisible();

  // UC8: entregar.
  await page.goto(joao);
  await page.getByRole('button', { name: 'Confirmar entrega' }).click();
  await sheet.getByRole('button', { name: 'Entregar 2 un.' }).click();
  await expect(page.getByText('Entregue', { exact: true })).toBeVisible();
  await page.goto('/');
  await attention.getByText('Entregue com saldo').click();
  await attention.getByRole('link', { name: /João #1.*Receber/ }).click();

  // UC9: receber o restante.
  await page.getByRole('button', { name: 'Registrar pagamento' }).click();
  await sheet.getByRole('button', { name: 'Registrar pagamento' }).click();
  await expect(recordStatus(page, 'Pago')).toBeVisible();

  // UC10: cancelar com adiantamento; a unidade comprada vira sobra.
  await page.goto(pedro);
  await chooseAction(page, 'Cancelar pedido');
  await sheet.getByRole('radio', { name: /^Estornar R\$/ }).check();
  await sheet.getByRole('button', { name: 'Cancelar pedido' }).click();
  await expect(page.getByText('Estornado', { exact: true })).toBeVisible();
  await page.goto('/estoque');
  await page.getByRole('button', { name: 'Detalhes de Fone' }).click();
  await expect(page.getByText('1 disponível')).toBeVisible();

  await page.goto('/');
  const result = page.getByRole('region', { name: 'Resultado dos últimos seis meses' });
  // A tabela fica recolhida debaixo do gráfico.
  await result.getByText('Ver os números dos seis meses').click();
  await expect(result.getByRole('row', { name: /^Vendas/ })).toContainText(/R\$\s300,00/);
  await expect(result.getByRole('row', { name: /^Lucro realizado/ })).toContainText(/R\$\s120,00/);
  await expectAccessible(page, 'painel com resultado');
  expect(blocked).toEqual([]);
});
