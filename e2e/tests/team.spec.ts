import { type Browser, type Page, expect } from '@playwright/test';
import {
  PASSWORD,
  choose,
  confirmAction,
  createOrganization,
  expectAccessible,
  linkSentTo,
  newPerson,
  post,
  signIn,
  signUp,
  test,
  uniqueEmail,
  chooseAction,
} from '../support/app.js';

test.beforeEach(async ({ page }) => {
  await signUp(page, 'Ana', uniqueEmail('equipe'));
  await createOrganization(page, 'Loja da Ana');
});

/** Convida pela tela de equipe e devolve a pessoa já dentro, no navegador dela. */
async function hire(browser: Browser, page: Page, name: string, profile: string) {
  const email = uniqueEmail(name.toLowerCase());
  await page.goto('/configuracoes/equipe');
  await page.getByLabel('E-mail da pessoa').fill(email);
  await choose(page, 'Perfil', new RegExp(`^${profile}`));
  await page.getByRole('button', { name: 'Convidar' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: email })).toContainText(profile);
  await expect(page.getByText(`Convite criado para ${email}`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copiar link' })).toBeVisible();

  const person = await newPerson(browser, page);
  const invitation = await linkSentTo(email, '/convite#');
  await person.goto(invitation);
  await signUp(person, name, email);
  await person.goto(invitation);
  await person.getByRole('button', { name: 'Aceitar convite' }).click();
  await expect(
    person.getByRole('heading', { name: /^(Bom dia|Boa tarde|Boa noite), / }),
  ).toBeVisible();
  return { person, email };
}

test('cada perfil vê e faz só o que pode', async ({ page, browser }) => {
  // Quatro pessoas e muitas telas, cada uma conferida nos dois temas.
  test.slow();
  const product = await post(page, '/products', {
    name: 'Fone',
    suggestedPriceMinor: '10000',
    estimatedCost: { amountMinor: '4000', currency: 'BRL' },
  });
  const customer = await post(page, '/customers', { name: 'João' });
  const order = await post(page, '/orders', {
    customerId: customer.id,
    items: [{ productId: product.id, quantity: 1, unitPriceMinor: '10000' }],
  });

  const seller = await hire(browser, page, 'Vitor', 'Vendedor');
  await expectAccessible(page, 'equipe');
  const bia = seller.person;
  for (const name of ['Compras', 'Estoque', 'Financeiro']) {
    await expect(bia.getByRole('link', { name, exact: true })).toHaveCount(0);
  }
  await expect(bia.getByRole('region', { name: 'Resultado dos últimos seis meses' })).toHaveCount(
    0,
  );
  await expect(bia.getByRole('heading', { name: 'Quem mais deve' })).toHaveCount(0);
  await expect(bia.getByRole('heading', { name: 'A receber', exact: true })).toHaveCount(0);
  await expectAccessible(bia, 'painel do vendedor');
  await bia.goto(`/pedidos/${order.id}`);
  await expect(bia.getByRole('button', { name: 'Registrar pagamento' })).toBeVisible();
  await expect(bia.getByRole('region', { name: 'Resultado', exact: true })).toHaveCount(0);
  await bia.goto('/produtos');
  await expect(bia.getByText('R$ 100,00').filter({ visible: true })).toBeVisible();
  await expect(bia.getByText('R$ 40,00')).toHaveCount(0);
  for (const path of ['/compras', '/estoque', '/financeiro']) {
    await bia.goto(path);
    await expect(bia.getByText('Seu perfil não permite acessar esta tela.')).toBeVisible();
  }
  await bia.goto('/configuracoes');
  await expect(bia.getByRole('heading', { name: 'Senha' })).toBeVisible();
  await expect(bia.getByRole('link', { name: 'Equipe' })).toHaveCount(0);

  const buyer = await hire(browser, page, 'Caio', 'Comprador');
  const caio = buyer.person;
  await caio.goto(`/pedidos/${order.id}`);
  const result = caio.getByRole('region', { name: 'Resultado', exact: true });
  await expect(result).toContainText('Custo estimado');
  await expect(result).not.toContainText('Lucro');
  await expect(caio.getByRole('button', { name: 'Registrar pagamento' })).toHaveCount(0);
  await expect(caio.getByRole('link', { name: 'Editar' })).toHaveCount(0);
  await caio.goto('/clientes');
  await expect(caio.getByRole('button', { name: 'Novo cliente' })).toHaveCount(0);
  await caio.getByRole('button', { name: /João/ }).click();
  await expect(
    caio.getByRole('link', { name: 'Novo pedido' }).filter({ visible: true }),
  ).toHaveCount(0);
  await caio.getByRole('button', { name: 'Ver cadastro' }).click();
  await expect(caio.getByRole('dialog').getByLabel('Nome')).toBeDisabled();
  await expectAccessible(caio, 'cliente só para consulta');
  await caio.goto('/pedidos/novo');
  await expect(caio.getByText('Seu perfil não permite acessar esta tela.')).toBeVisible();
  await caio.goto('/compras');
  await expect(caio.getByRole('link', { name: 'Nova lista' })).toBeVisible();

  // Desativar tira o acesso na hora; reativar devolve.
  await page.goto('/configuracoes/equipe');
  const row = page.getByRole('listitem').filter({ hasText: seller.email });
  await row.getByRole('button', { name: 'Desativar' }).click();
  await expectAccessible(page, 'desativar pessoa');
  await confirmAction(page, 'Desativar acesso');
  await expect(row.getByRole('button', { name: 'Reativar' })).toBeVisible();
  await bia.goto('/pedidos');
  await expect(bia.getByRole('heading', { name: 'Sua organização' })).toBeVisible();
  await row.getByRole('button', { name: 'Reativar' }).click();
  await expect(row.getByRole('button', { name: 'Desativar' })).toBeVisible();

  await bia.context().close();
  await caio.context().close();
});

/** Um quadrado laranja de 4 × 4. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEklEQVR4nGP43+r7HxkzkC4AAPxPLQFO6903AAAAAElFTkSuQmCC',
  'base64',
);

test('configura a loja, e o que muda aparece no pedido', async ({ page }) => {
  await page.goto('/configuracoes');
  await expectAccessible(page, 'configurações da loja');
  const area = (name: RegExp) => page.getByRole('button', { name }).click();
  await area(/^Integrações e taxas/);
  // Uma senha comum é recusada antes de qualquer conexão.
  await page.getByLabel('E-mail do Gmail').fill('loja@gmail.com');
  await page.getByLabel(/^Senha de app/).fill('senha-comum');
  await page.getByRole('button', { name: 'Conectar Gmail' }).click();
  await expect(page.getByText('A senha de app tem 16 letras.')).toBeVisible();
  await area(/^Operação e mensagens/);
  await page.getByRole('checkbox', { name: 'Dinheiro' }).click();
  await page.getByLabel('Prazo de entrega sugerido, em dias').fill('7');
  await page.getByRole('button', { name: 'Salvar vendas' }).click();
  await expect(page.getByText('Vendas: alterações salvas.')).toBeVisible();
  await page.getByLabel('Saudação').fill('Oi, {nome}!');
  await page.getByLabel('Rodapé').fill('Pix: loja@teste.dev');
  await page.getByRole('button', { name: 'Salvar mensagens' }).click();
  await expect(page.getByText('Mensagens: alterações salvas.')).toBeVisible();

  await area(/^Identidade da loja/);
  await page.getByLabel('Arquivo da logo').setInputFiles({
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  await expect(page.getByText('Logo atualizada.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remover', exact: true })).toBeVisible();

  const product = await post(page, '/products', { name: 'Fone', suggestedPriceMinor: '10000' });
  const customer = await post(page, '/customers', { name: 'Maria' });
  const order = await post(page, '/orders', {
    customerId: customer.id,
    items: [{ productId: product.id, quantity: 1, unitPriceMinor: '10000' }],
  });
  await page.goto('/pedidos/novo');
  await expect(page.getByRole('button', { name: /^Previsão de atendimento: \d/ })).toBeVisible();
  await page.goto(`/pedidos/${order.id}`);
  const sheet = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Registrar pagamento' }).click();
  await expect(sheet.getByRole('radio', { name: 'Pix' })).toBeChecked();
  await expect(sheet.getByRole('radio', { name: 'Dinheiro' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await chooseAction(page, 'Enviar proposta');
  await expect(sheet.getByLabel('Texto da mensagem')).toHaveValue(
    /^Oi, Maria! Pedido #1[\s\S]*Pix: loja@teste\.dev$/,
  );
});

test('troca o nome e a senha e vê os aparelhos', async ({ page, browser }) => {
  await page.goto('/configuracoes/conta');
  await expect(page.getByText('Este aparelho')).toBeVisible();
  await expectAccessible(page, 'minha conta');
  const email = await page.getByLabel('E-mail').inputValue();

  // Um segundo aparelho, que a troca de senha precisa desconectar.
  const other = await newPerson(browser, page);
  await other.goto('/entrar');
  await signIn(other, email);
  await expect(
    other.getByRole('heading', { name: /^(Bom dia|Boa tarde|Boa noite), / }),
  ).toBeVisible();

  await page.getByLabel('Seu nome').fill('Ana Souza');
  await page.getByRole('button', { name: 'Salvar nome' }).click();
  await expect(page.getByText('Nome atualizado.')).toBeVisible();

  await page.getByLabel('Senha atual').fill('senha-errada-qualquer');
  await page.getByLabel(/^Nova senha/).fill('outra-senha-bem-longa');
  await page.getByRole('button', { name: 'Trocar senha' }).click();
  await expect(page.getByText('A senha atual não confere.')).toBeVisible();
  await page.getByLabel('Senha atual').fill(PASSWORD);
  await page.getByRole('button', { name: 'Trocar senha' }).click();
  await expect(page.getByText('Senha trocada. Os outros aparelhos saíram da conta.')).toBeVisible();

  await other.goto('/pedidos');
  await expect(other.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Este aparelho')).toBeVisible();
  await other.context().close();
});
