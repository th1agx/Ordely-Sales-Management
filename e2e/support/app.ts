import { randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type Locator, type Page, expect, test as base } from '@playwright/test';

export const PASSWORD = 'uma-senha-de-teste-longa';

/** Um endereço por navegador: o limite de tentativas é contado por IP. */
const clientAddress = () => `10.${randomInt(255)}.${randomInt(255)}.${randomInt(1, 255)}`;

export const test = base.extend({
  extraHTTPHeaders: async ({}, use) => {
    await use({ 'x-forwarded-for': clientAddress() });
  },
});

export const uniqueEmail = (name: string) => `${name}-${randomUUID().slice(0, 8)}@teste.dev`;

/** Outra pessoa, no próprio navegador, com a mesma tela do projeto em execução. */
export async function newPerson(browser: Browser, page: Page): Promise<Page> {
  const context = await browser.newContext({
    viewport: page.viewportSize(),
    baseURL: new URL(page.url()).origin,
    locale: 'pt-BR',
    extraHTTPHeaders: { 'x-forwarded-for': clientAddress() },
  });
  return context.newPage();
}

/** Último link enviado ao endereço, lido do log da API. */
export async function linkSentTo(email: string, containing: string): Promise<string> {
  let link = '';
  await expect
    .poll(() => {
      const log = readFileSync(new URL('../.logs/api.log', import.meta.url), 'utf8');
      for (const line of log.split('\n')) {
        if (!line.includes(email)) continue;
        const message = (JSON.parse(line) as { msg?: string }).msg ?? '';
        if (!message.startsWith(`E-mail para ${email}:`)) continue;
        const found = message.match(/https?:\/\/\S+/g)?.find((url) => url.includes(containing));
        if (found) link = found;
      }
      return link;
    })
    .not.toBe('');
  return link;
}

/** Acessibilidade WCAG 2.2 AA (inclui contraste) nos dois temas e nenhuma rolagem horizontal. */
export async function expectAccessible(page: Page, screen: string): Promise<void> {
  // Na troca de tela, o título da aba chega um instante depois do conteúdo.
  await expect(page).toHaveTitle(/./);
  for (const theme of ['light', 'dark'] as const) {
    await page.evaluate((value) => {
      document.documentElement.dataset['theme'] = value;
    }, theme);
    // A folha entra com uma transição curta, que altera as cores enquanto dura. Uma animação
    // interrompida (o esqueleto que dá lugar à lista) também conta como terminada.
    // A transição de algo escondido (dentro de um bloco recolhido) nunca termina, e o axe não
    // o examina: só se espera o que está à vista, com um teto. A animação ligada à rolagem (a faixa
    // do topo) também não termina: anda com a página, e não com o relógio.
    await page.evaluate(() => {
      const visible = document.getAnimations().filter((animation) => {
        if (animation.timeline !== document.timeline) return false;
        const target = (animation.effect as KeyframeEffect | null)?.target;
        return target?.checkVisibility() ?? true;
      });
      return Promise.race([
        Promise.allSettled(visible.map((animation) => animation.finished)),
        new Promise((resolve) => setTimeout(resolve, 2000)),
      ]);
    });
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const summary = violations.map(
      ({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(' | ')}`,
    );
    expect.soft(summary, `acessibilidade em ${screen}, tema ${theme}`).toEqual([]);
  }
  const overflows = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect.soft(overflows, `rolagem horizontal em ${screen}`).toBe(false);
}

/** Chama a API de dentro da página, com a sessão aberta. */
export function post(page: Page, path: string, body: object): Promise<{ id: string }> {
  return page.evaluate(
    async ([url, json]) => {
      const response = await fetch(url!, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
        body: json!,
      });
      if (!response.ok) throw new Error(`${url} respondeu ${response.status}`);
      return (await response.json()) as { id: string };
    },
    [`/api/v1${path}`, JSON.stringify(body)],
  );
}

export async function signUp(page: Page, name: string, email: string): Promise<void> {
  await page.goto('/criar-conta');
  await page.getByLabel('Seu nome').fill(name);
  await page.getByLabel('E-mail').fill(email);
  // A dica do campo faz parte do nome acessível.
  await page.getByLabel(/^Senha/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeVisible();
  await page.goto(await linkSentTo(email, 'verify-email'));
}

export async function signIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

export async function createOrganization(page: Page, name: string): Promise<void> {
  await expect(page.getByRole('heading', { name: 'Sua organização' })).toBeVisible();
  await page.getByLabel('Nome do negócio').fill(name);
  await page.getByRole('button', { name: 'Criar organização' }).click();
  await expect(
    page.getByRole('heading', { name: /^(Bom dia|Boa tarde|Boa noite), / }),
  ).toBeVisible();
}

/** Escolhe numa lista suspensa: abre pelo nome e toca na opção. */
export async function choose(scope: Page | Locator, label: string, option: string | RegExp) {
  await scope.getByRole('combobox', { name: label, exact: true }).click();
  const page = 'page' in scope ? scope.page() : scope;
  await page.getByRole('option', { name: option }).click();
}

/**
 * A situação ao lado do título da ficha. A mesma palavra ("Pago") também é o nome de um valor na
 * ficha e no comprovante, que existem com o pedido pago ou não.
 */
export const recordStatus = (page: Page, status: string): Locator =>
  page.getByRole('heading', { level: 1 }).locator('..').getByText(status, { exact: true });

/** Responde a uma confirmação pelo botão da ação. */
export async function confirmAction(page: Page, action: string) {
  await page.getByRole('alertdialog').getByRole('button', { name: action }).click();
}

/** Escolhe uma ação da tela que está dentro do botão "Ações". */
export async function chooseAction(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Ações', exact: true }).click();
  await page.getByRole('menuitem', { name, exact: true }).click();
}

/** Abre o menu "Ações", confere o que não pode estar nele e fecha. */
export async function expectNoAction(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Ações', exact: true }).click();
  await expect(page.getByRole('menuitem').first()).toBeVisible();
  await expect(page.getByRole('menuitem', { name, exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
}

/** No celular, a conta fica no menu "Mais"; no desktop, no botão "Conta". */
export async function signOut(page: Page): Promise<void> {
  const more = page.getByRole('button', { name: 'Mais', exact: true });
  // O nome do botão é a loja e a pessoa, seguidos do que ele abre.
  const account = page.getByRole('button', { name: /conta e loja$/i });
  await expect(more.or(account).first()).toBeVisible();
  if (await more.isVisible()) {
    await more.click();
    await page.getByRole('button', { name: 'Sair' }).click();
  } else {
    await account.click();
    await page.getByRole('menuitem', { name: 'Sair' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
}
