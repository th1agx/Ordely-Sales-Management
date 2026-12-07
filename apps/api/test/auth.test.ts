import { meSchema } from '@ordely/contracts';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  APP_URL,
  PASSWORD,
  type TestApp,
  addMember,
  createClient,
  createOrganization,
  createTestApp,
  databaseUrl,
  resetDatabase,
  signUp,
  totpCode,
} from './support/app.js';

const signIn = (client: ReturnType<typeof createClient>, email: string, password = PASSWORD) =>
  client.post('/api/v1/auth/sign-in/email').send({ email, password });

describe.skipIf(!databaseUrl)('authentication', () => {
  let context: TestApp;

  beforeAll(async () => {
    context = await createTestApp();
  });
  beforeEach(() => resetDatabase(context.prisma));
  afterAll(() => context.app.close());

  it('deletes the own account only through the e-mailed link, never leaving a store without owner', async () => {
    const ana = await signUp(context, 'ana@teste.dev');
    await createOrganization(ana, 'Loja da Ana');
    const beto = await addMember(context, ana, 'beto@teste.dev', 'seller');
    const follow = (client: ReturnType<typeof createClient>, link: URL) =>
      client.get(`${link.pathname}${link.search}`);

    // A única dona da loja não sai, nem pela rota da biblioteca.
    expect((await ana.post('/api/v1/account/deletion').expect(409)).body.code).toBe('LAST_OWNER');
    await ana.post('/api/v1/auth/delete-user').send({ callbackURL: '/' }).expect(200);
    await follow(ana, context.mailer.linkFor('ana@teste.dev')).expect(400);
    await ana.get('/api/v1/me').expect(200);

    // Pedir não apaga: só o link, aberto por quem está na conta.
    await beto.post('/api/v1/account/deletion').expect(202);
    const link = context.mailer.linkFor('beto@teste.dev');
    expect(context.mailer.sent.at(-1)!.subject).toBe('Confirme a exclusão da sua conta na Ordely');
    await beto.get('/api/v1/me').expect(200);
    await follow(createClient(context), link).expect(404);
    const done = await follow(beto, link).expect(302);
    expect(done.headers.location).toBe('/entrar?conta=excluida');
    await beto.get('/api/v1/me').expect(401);
    await signIn(createClient(context), 'beto@teste.dev').expect(401);
    expect(await context.prisma.user.count({ where: { email: 'beto@teste.dev' } })).toBe(0);
    // A loja guarda que a pessoa saiu, sem o nome nem o e-mail.
    const left = await context.prisma.auditEvent.findMany({
      where: { action: 'member.account_deleted' },
    });
    expect(left).toHaveLength(1);
    expect(JSON.stringify(left[0])).not.toContain('beto');
  });

  it('asks for the authenticator code after the password once two-step sign-in is on', async () => {
    const ana = await signUp(context, 'ana@teste.dev');
    await ana
      .post('/api/v1/auth/two-factor/enable')
      .send({ password: 'errada-123456' })
      .expect(400);
    const enabled = await ana
      .post('/api/v1/auth/two-factor/enable')
      .send({ password: PASSWORD })
      .expect(200);
    const { totpURI, backupCodes } = enabled.body as { totpURI: string; backupCodes: string[] };
    expect(totpURI).toMatch(/^otpauth:\/\/totp\/Ordely:/);
    expect(backupCodes.length).toBeGreaterThan(0);
    // Só liga depois de confirmar um código do aplicativo.
    expect(
      meSchema.parse((await ana.get('/api/v1/me').expect(200)).body).user.twoFactorEnabled,
    ).toBe(false);
    await ana
      .post('/api/v1/auth/two-factor/verify-totp')
      .send({ code: totpCode(totpURI) })
      .expect(200);
    expect(
      meSchema.parse((await ana.get('/api/v1/me').expect(200)).body).user.twoFactorEnabled,
    ).toBe(true);
    const stored = await context.prisma.twoFactor.findFirstOrThrow();
    expect(stored.secret).not.toContain(new URL(totpURI).searchParams.get('secret'));

    // A senha sozinha não abre a conta.
    const phone = createClient(context);
    const first = await signIn(phone, 'ana@teste.dev').expect(200);
    expect(first.body).toMatchObject({ twoFactorRedirect: true });
    await phone.get('/api/v1/me').expect(401);
    await phone.post('/api/v1/auth/two-factor/verify-totp').send({ code: '000000' }).expect(401);
    await phone.get('/api/v1/me').expect(401);
    await phone
      .post('/api/v1/auth/two-factor/verify-totp')
      .send({ code: totpCode(totpURI) })
      .expect(200);
    await phone.get('/api/v1/me').expect(200);

    // Um código de reserva entra uma vez só.
    const laptop = createClient(context);
    await signIn(laptop, 'ana@teste.dev').expect(200);
    await laptop
      .post('/api/v1/auth/two-factor/verify-backup-code')
      .send({ code: backupCodes[0] })
      .expect(200);
    await laptop.get('/api/v1/me').expect(200);
    const again = createClient(context);
    await signIn(again, 'ana@teste.dev').expect(200);
    await again
      .post('/api/v1/auth/two-factor/verify-backup-code')
      .send({ code: backupCodes[0] })
      .expect(401);
    await again.get('/api/v1/me').expect(401);

    // Desligar pede a senha; depois a senha basta de novo.
    await ana.post('/api/v1/auth/two-factor/disable').send({ password: PASSWORD }).expect(200);
    const after = await signIn(createClient(context), 'ana@teste.dev').expect(200);
    expect(after.body).not.toHaveProperty('twoFactorRedirect');
  });

  it('does not sign in before the e-mail is verified', async () => {
    const client = createClient(context);
    await client
      .post('/api/v1/auth/sign-up/email')
      .send({ name: 'Ana', email: 'ana@teste.dev', password: PASSWORD })
      .expect(200);
    const response = await signIn(client, 'ana@teste.dev').expect(403);
    expect(response.body.code).toBe('EMAIL_NOT_VERIFIED');
    await client.get('/api/v1/me').expect(401);
  });

  it('refuses short passwords', async () => {
    await createClient(context)
      .post('/api/v1/auth/sign-up/email')
      .send({ name: 'Ana', email: 'ana@teste.dev', password: 'curta' })
      .expect(400);
  });

  it('stores a password hash, never the password', async () => {
    await signUp(context, 'ana@teste.dev');
    const account = await context.prisma.account.findFirstOrThrow();
    expect(account.password).toBeTruthy();
    expect(account.password).not.toContain(PASSWORD);
  });

  it('signs in after verification and describes the user', async () => {
    const client = await signUp(context, 'ana@teste.dev');
    const response = await client.get('/api/v1/me').expect(200);
    const me = meSchema.parse(response.body);
    expect(me.user.email).toBe('ana@teste.dev');
    expect(me.organizations).toEqual([]);
    expect(me.activeOrganizationId).toBeNull();
  });

  it('revokes the session on sign out', async () => {
    const client = await signUp(context, 'ana@teste.dev');
    const signedIn = await signIn(client, 'ana@teste.dev').expect(200);
    const cookie = signedIn.get('Set-Cookie')!.map((value) => value.split(';')[0]);
    await client.post('/api/v1/auth/sign-out').send({}).expect(200);
    // Mesmo reapresentado, o cookie antigo não vale mais.
    await createClient(context).get('/api/v1/me').set('Cookie', cookie.join('; ')).expect(401);
  });

  it('lets an unused session expire after 7 days', async () => {
    await signUp(context, 'ana@teste.dev');
    const session = await context.prisma.session.findFirstOrThrow();
    const days = (session.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThanOrEqual(7);
  });

  it('ends a session 30 days after sign in, even while in use', async () => {
    const client = await signUp(context, 'ana@teste.dev');
    await client.get('/api/v1/me').expect(200);
    const session = await context.prisma.session.findFirstOrThrow();
    await context.prisma.session.update({
      where: { id: session.id },
      data: { createdAt: new Date(Date.now() - 31 * 86_400_000) },
    });
    const response = await client.get('/api/v1/me').expect(401);
    expect(response.body.code).toBe('UNAUTHENTICATED');
    expect(await context.prisma.session.count({ where: { id: session.id } })).toBe(0);
  });

  it('resets the password and ends the other sessions', async () => {
    const client = await signUp(context, 'ana@teste.dev');
    await createClient(context)
      .post('/api/v1/auth/request-password-reset')
      .send({ email: 'ana@teste.dev', redirectTo: `${APP_URL}/redefinir-senha` })
      .expect(200);
    const link = context.mailer.linkFor('ana@teste.dev');
    const token = link.pathname.split('/').pop();
    await createClient(context)
      .post('/api/v1/auth/reset-password')
      .send({ token, newPassword: 'outra-senha-bem-comprida' })
      .expect(200);
    await client.get('/api/v1/me').expect(401);
    await signIn(createClient(context), 'ana@teste.dev').expect(401);
    await signIn(createClient(context), 'ana@teste.dev', 'outra-senha-bem-comprida').expect(200);
  });

  it('does not reveal whether an e-mail has an account', async () => {
    const response = await createClient(context)
      .post('/api/v1/auth/request-password-reset')
      .send({ email: 'ninguem@teste.dev', redirectTo: `${APP_URL}/redefinir-senha` })
      .expect(200);
    expect(response.body.status).toBe(true);
    expect(context.mailer.sent.filter((m) => m.to === 'ninguem@teste.dev')).toEqual([]);
  });

  it('limits repeated sign-in attempts from the same address', async () => {
    const attacker = createClient(context);
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 7; attempt += 1) {
      statuses.push((await signIn(attacker, 'ana@teste.dev', 'senha-errada-mesmo')).status);
    }
    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses.slice(5)).toEqual([429, 429]);
    // O bloqueio é do endereço, não de todos: quem está em outra rede continua entrando.
    expect(
      (await signIn(createClient(context), 'ana@teste.dev', 'senha-errada-mesmo')).status,
    ).toBe(401);
    expect(await context.prisma.rateLimit.count()).toBeGreaterThan(0);
  });

  it('refuses writes coming from another origin', async () => {
    const client = await signUp(context, 'ana@teste.dev');
    const response = await client
      .post('/api/v1/organizations')
      .set('Origin', 'https://site-malicioso.test')
      .send({ name: 'Loja', baseCurrency: 'BRL' })
      .expect(403);
    expect(response.body.code).toBe('INVALID_ORIGIN');
    expect(await context.prisma.organization.count()).toBe(0);
  });

  it('keeps Google sign-in off without credentials', async () => {
    await createClient(context).get('/api/v1/auth-options').expect(200, { google: false });
    await createClient(context)
      .post('/api/v1/auth/sign-in/social')
      .send({ provider: 'google', callbackURL: '/' })
      .expect(404);
  });
});

describe.skipIf(!databaseUrl)('production-like configuration', () => {
  let context: TestApp;

  beforeAll(async () => {
    context = await createTestApp({
      APP_URL: 'https://app.ordely.test',
      GOOGLE_CLIENT_ID: 'id-de-teste.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'segredo-de-teste',
    });
    await resetDatabase(context.prisma);
  });
  afterAll(() => context.app.close());

  it('issues a Secure, HttpOnly, SameSite session cookie', async () => {
    const client = createClient(context).set('Origin', 'https://app.ordely.test');
    await client
      .post('/api/v1/auth/sign-up/email')
      .send({ name: 'Ana', email: 'ana@teste.dev', password: PASSWORD, callbackURL: '/' })
      .expect(200);
    const link = context.mailer.linkFor('ana@teste.dev');
    const response = await client.get(`${link.pathname}${link.search}`).expect(302);
    const cookie = response.get('Set-Cookie')!.find((value) => value.includes('session_token'));
    expect(cookie).toMatch(/^__Secure-ordely/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Lax');
  });

  it('sends the user to Google with our callback address', async () => {
    await createClient(context).get('/api/v1/auth-options').expect(200, { google: true });
    const response = await createClient(context)
      .set('Origin', 'https://app.ordely.test')
      .post('/api/v1/auth/sign-in/social')
      .send({ provider: 'google', callbackURL: '/' })
      .expect(200);
    const url = new URL(response.body.url);
    expect(url.hostname).toBe('accounts.google.com');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://app.ordely.test/api/v1/auth/callback/google',
    );
  });
});
