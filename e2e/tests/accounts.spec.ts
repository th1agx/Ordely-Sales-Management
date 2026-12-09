import { expect } from '@playwright/test';
import {
  createOrganization,
  expectAccessible,
  linkSentTo,
  newPerson,
  signIn,
  signOut,
  signUp,
  test,
  uniqueEmail,
} from '../support/app.js';

test('cria a conta, a organização, sai e entra de novo', async ({ page }) => {
  const email = uniqueEmail('dona');
  await page.goto('/entrar');
  await expectAccessible(page, 'entrar');
  await page.goto('/criar-conta');
  await expectAccessible(page, 'criar conta');
  await signUp(page, 'Ana', email);
  await expect(page.getByRole('heading', { name: 'Sua organização' })).toBeVisible();
  await expectAccessible(page, 'criar organização');
  await createOrganization(page, 'Loja da Ana');
  await expectAccessible(page, 'painel');

  const [session] = (await page.context().cookies()).filter((cookie) =>
    cookie.name.includes('session_token'),
  );
  expect(session).toMatchObject({ httpOnly: true, sameSite: 'Lax' });

  await signOut(page);
  await page.goto('/configuracoes');
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  await signIn(page, email);
  await expect(page.getByRole('heading', { name: 'Configurações' })).toBeVisible();
  await expectAccessible(page, 'configurações');
});

test('convida uma pessoa, que entra como vendedora', async ({ page, browser }) => {
  const owner = uniqueEmail('dona');
  const invited = uniqueEmail('membro');
  await signUp(page, 'Ana', owner);
  await createOrganization(page, 'Loja da Ana');
  await page.goto('/configuracoes/equipe');
  await page.getByLabel('E-mail da pessoa').fill(invited);
  await page.getByRole('button', { name: 'Convidar' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: invited })).toBeVisible();

  const member = await newPerson(browser, page);
  const invitation = await linkSentTo(invited, '/convite#');
  await member.goto(invitation);
  await expect(member.getByRole('heading', { name: 'Entrar em Loja da Ana' })).toBeVisible();
  await expectAccessible(member, 'convite');
  await signUp(member, 'Bia', invited);
  await member.goto(invitation);
  await member.getByRole('button', { name: 'Aceitar convite' }).click();
  await expect(
    member.getByRole('heading', { name: /^(Bom dia|Boa tarde|Boa noite), / }),
  ).toBeVisible();

  await member.goto('/configuracoes');
  await expect(member.getByRole('heading', { name: 'Seus dados' })).toBeVisible();
  await expect(member.getByRole('heading', { name: 'Organização' })).toHaveCount(0);
  await member.goto('/configuracoes/equipe');
  await expect(member.getByText('Seu perfil não permite acessar esta tela.')).toBeVisible();
  await member.context().close();
});

test('recupera a senha', async ({ page }) => {
  const email = uniqueEmail('esquecida');
  await signUp(page, 'Carla', email);
  await createOrganization(page, 'Loja da Carla');
  await signOut(page);

  await page.goto('/esqueci-senha');
  await expectAccessible(page, 'recuperar senha');
  await page.getByLabel('E-mail').fill(email);
  await page.getByRole('button', { name: 'Enviar link' }).click();
  await page.goto(await linkSentTo(email, 'reset-password'));
  await page.getByLabel('Nova senha').fill('outra-senha-bem-longa');
  await page.getByRole('button', { name: 'Salvar nova senha' }).click();
  await expect(page.getByRole('heading', { name: 'Senha alterada' })).toBeVisible();

  await page.goto('/entrar');
  await signIn(page, email, 'outra-senha-bem-longa');
  await expect(
    page.getByRole('heading', { name: /^(Bom dia|Boa tarde|Boa noite), / }),
  ).toBeVisible();
});
