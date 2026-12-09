import { expect } from '@playwright/test';
import {
  createOrganization,
  expectAccessible,
  signUp,
  test,
  uniqueEmail,
  chooseAction,
} from '../support/app.js';

test.beforeEach(async ({ page }) => {
  await signUp(page, 'Ana', uniqueEmail('cadastros'));
  await createOrganization(page, 'Loja da Ana');
});

test('cadastra, encontra, duplica e inativa produtos', async ({ page }) => {
  const sheet = page.getByRole('dialog');
  const sku = sheet.getByLabel('SKU');
  await page.goto('/produtos');
  await expectAccessible(page, 'produtos vazio');

  await page.getByRole('button', { name: 'Novo produto' }).click();
  await expect(sku).toHaveValue('P01');
  await expect(sku).not.toBeEditable();
  await sheet.getByLabel('Nome', { exact: true }).fill('Câmera GoPro');
  await sheet.getByLabel('Preço de venda sugerido em BRL').pressSequentially('459990');
  await sheet.getByRole('button', { name: /^Categoria:/ }).click();
  await page.keyboard.type('Foto');
  await expectAccessible(page, 'combobox de categoria');
  await page.keyboard.press('Enter');
  // A categoria nova se confirma numa folha própria.
  await page.getByRole('button', { name: 'Salvar categoria' }).click();
  await expect(page.getByRole('button', { name: 'Categoria: Foto' })).toBeVisible();
  await expectAccessible(page, 'formulário de produto');
  await sheet.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Produto cadastrado com o SKU P01.')).toBeVisible();
  await expect(page.getByText('R$ 4.599,90').filter({ visible: true })).toBeVisible();

  const search = page.getByRole('searchbox');
  await search.fill('camera');
  const row = page.getByRole('button', { name: /Câmera GoPro/ });
  await expect(row).toBeVisible();
  await expect(page).toHaveURL(/busca=camera/);
  await expectAccessible(page, 'lista de produtos');

  await row.click();
  await expect(page.getByRole('heading', { name: 'Câmera GoPro' })).toBeVisible();
  await expectAccessible(page, 'ficha do produto');
  await chooseAction(page, 'Duplicar');
  await expect(sku).toHaveValue('P02');
  await sheet.getByLabel('Nome', { exact: true }).fill('Câmera GoPro preta');
  await sheet.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Produto cadastrado com o SKU P02.')).toBeVisible();

  // Quem duplica vai para a ficha do produto novo.
  await expect(page.getByRole('heading', { name: 'Câmera GoPro preta' })).toBeVisible();
  await chooseAction(page, 'Inativar');
  await expect(page.getByText('Produto inativado.')).toBeVisible();
  await page.goto('/produtos');
  await expect(page.getByRole('button', { name: /Câmera GoPro/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Câmera GoPro preta/ })).toHaveCount(0);
  await page.getByRole('button', { name: /^Inativos/ }).click();
  await expect(page.getByRole('button', { name: /Câmera GoPro preta/ })).toBeVisible();

  await page.getByRole('button', { name: 'Gerenciar categorias' }).click();
  await expect(sheet.getByLabel('Nome da categoria Foto')).toBeVisible();
  await expectAccessible(page, 'categorias');
});

test('cadastra clientes, avisa telefone repetido e arquiva', async ({ page }) => {
  const sheet = page.getByRole('dialog');
  await page.goto('/clientes');
  await page.getByRole('button', { name: 'Novo cliente' }).click();
  await sheet.getByRole('button', { name: 'Salvar cliente' }).click();
  await expect(sheet.getByText('Informe um nome.')).toBeVisible();
  await expect(sheet.getByText('Informe o CPF ou CNPJ.')).toBeVisible();
  await expectAccessible(page, 'formulário de cliente com erro');
  await sheet.getByLabel('Nome').fill('João Silva');
  // Cada campo recebe a máscara do que pede, e o documento tem os dígitos conferidos.
  await sheet.getByLabel('CPF ou CNPJ').fill('52998224724');
  await expect(sheet.getByLabel('CPF ou CNPJ')).toHaveValue('529.982.247-24');
  await sheet.getByLabel('WhatsApp').fill('45999887766');
  await expect(sheet.getByLabel('WhatsApp')).toHaveValue('(45) 99988-7766');
  await sheet.getByRole('button', { name: 'Salvar cliente' }).click();
  await expect(sheet.getByText('Confira o CPF ou CNPJ: os dígitos não batem.')).toBeVisible();
  await sheet.getByLabel('CPF ou CNPJ').fill('52998224725');
  await sheet.getByRole('button', { name: 'Salvar cliente' }).click();
  await expect(page.getByText('Cliente cadastrado.')).toBeVisible();

  await page.getByRole('button', { name: 'Novo cliente' }).click();
  await sheet.getByLabel('Nome').fill('Maria Silva');
  await sheet.getByLabel('CPF ou CNPJ').fill('11144477735');
  await sheet.getByLabel('Telefone').fill('(45) 99988-7766');
  await sheet.getByLabel('E-mail').click();
  await expect(sheet.getByText('Este número já está em: João Silva')).toBeVisible();
  await expectAccessible(page, 'aviso de telefone repetido');
  await sheet.getByRole('button', { name: 'Salvar cliente' }).click();

  await page.getByRole('searchbox').fill('joao');
  await expect(page.getByRole('button', { name: /Maria Silva/ })).toHaveCount(0);
  const joao = page.getByRole('button', { name: /João Silva/ });
  await expectAccessible(page, 'lista de clientes');

  // Pelo teclado: a linha abre a ficha com Enter; o cadastro abre e fecha dentro dela.
  await joao.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'João Silva' })).toBeVisible();
  await chooseAction(page, 'Editar');
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ações', exact: true })).toBeFocused();

  await chooseAction(page, 'Arquivar');
  await expect(page.getByText('Cliente arquivado.')).toBeVisible();
  await page.goto('/clientes');
  await expect(page.getByRole('button', { name: /Maria Silva/ })).toBeVisible();
  await expect(joao).toHaveCount(0);
  await page.getByRole('button', { name: /^Arquivados/ }).click();
  await expect(joao).toBeVisible();
});
