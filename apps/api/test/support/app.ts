import { createHmac } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Role } from '@ordely/domain';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { forgetPlanCatalog } from '../../src/modules/identity/plan-catalog.js';
import { configureApp } from '../../src/configure-app.js';
import { type GmailAccount, GmailTransport } from '../../src/infrastructure/gmail.js';
import { type Email, Mailer } from '../../src/infrastructure/mailer.js';
import { type FetchedQuote, QuoteFeed } from '../../src/infrastructure/market-quotes.js';
import {
  type InfinitePayCheck,
  InfinitePayApi,
  type MercadoPagoPayment,
  MercadoPagoApi,
  type MercadoPagoTokens,
  PaymentGatewayError,
} from '../../src/infrastructure/payment-gateways.js';
import { PrismaService } from '../../src/infrastructure/prisma.service.js';

export const databaseUrl = process.env['TEST_DATABASE_URL'];
export const APP_URL = 'http://localhost:3000';
export const PASSWORD = 'uma-senha-de-teste-longa';

/** Gmail de mentira: nenhum teste sai para a rede. */
export class MemoryGmail {
  readonly sent: { account: GmailAccount; fromName: string; email: Email }[] = [];
  /** Senhas que o "Google" recusa. */
  readonly refused = new Set<string>();

  send(account: GmailAccount, fromName: string, email: Email): Promise<void> {
    if (this.refused.has(account.appPassword)) return Promise.reject(new Error('EAUTH'));
    this.sent.push({ account, fromName, email });
    return Promise.resolve();
  }
}

/** Cotações de mentira: nenhum teste sai para a rede. */
export class MemoryQuoteFeed {
  quotes: FetchedQuote[] = [];
  failing = false;
  calls = 0;

  fetch(): Promise<FetchedQuote[]> {
    this.calls += 1;
    if (this.failing) return Promise.reject(new Error('offline'));
    return Promise.resolve(this.quotes);
  }
}

/** Mercado Pago de mentira: guarda as preferências e devolve os pagamentos combinados. */
export class MemoryMercadoPago {
  available = true;
  readonly preferences: {
    accessToken: string;
    reference: string;
    amountMinor: bigint;
    notificationUrl: string;
  }[] = [];
  readonly payments = new Map<string, MercadoPagoPayment>();
  tokens: MercadoPagoTokens = {
    accessToken: 'APP_USR-loja',
    refreshToken: 'TG-renova',
    expiresIn: 15_552_000,
    userId: '123456',
  };

  authorizationUrl(state: string, redirectUri: string): string {
    const url = new URL('https://auth.mercadopago.test/authorization');
    url.searchParams.set('state', state);
    url.searchParams.set('redirect_uri', redirectUri);
    return url.toString();
  }
  exchangeCode(code: string): Promise<MercadoPagoTokens> {
    if (code !== 'codigo-bom') return Promise.reject(new PaymentGatewayError('MP', 400));
    return Promise.resolve(this.tokens);
  }
  /** Os tokens de renovação usados; cada um vale uma vez, como no Mercado Pago. */
  readonly refreshes: string[] = [];
  refreshFailing = false;
  refresh(refreshToken: string): Promise<MercadoPagoTokens> {
    if (this.refreshFailing || this.refreshes.includes(refreshToken)) {
      return Promise.reject(new PaymentGatewayError('MP', 400));
    }
    this.refreshes.push(refreshToken);
    const n = this.refreshes.length;
    return Promise.resolve({
      ...this.tokens,
      accessToken: `APP_USR-renovado-${n}`,
      refreshToken: `TG-renova-${n}`,
    });
  }
  createPreference(
    accessToken: string,
    input: { reference: string; amountMinor: bigint; notificationUrl: string },
  ): Promise<{ url: string }> {
    this.preferences.push({ accessToken, ...input });
    return Promise.resolve({ url: `https://mercadopago.test/checkout/${input.reference}` });
  }
  payment(_accessToken: string, id: string): Promise<MercadoPagoPayment> {
    const found = this.payments.get(id);
    return found ? Promise.resolve(found) : Promise.reject(new PaymentGatewayError('MP', 404));
  }
}

/** InfinitePay de mentira: `paid` diz quais transações o `payment_check` confirma. */
export class MemoryInfinitePay {
  readonly links: { handle: string; reference: string; amountMinor: bigint; webhookUrl: string }[] =
    [];
  readonly paid = new Map<string, InfinitePayCheck>();

  createLink(input: {
    handle: string;
    reference: string;
    amountMinor: bigint;
    webhookUrl: string;
  }) {
    this.links.push(input);
    return Promise.resolve({ url: `https://checkout.infinitepay.test/${input.reference}` });
  }
  check(input: { handle: string; reference: string; transactionNsu: string; slug: string }) {
    return Promise.resolve(
      this.paid.get(`${input.handle}:${input.reference}:${input.transactionNsu}:${input.slug}`) ?? {
        paid: false,
        amountMinor: 0n,
        captureMethod: null,
      },
    );
  }
}

export class MemoryMailer extends Mailer {
  readonly sent: Email[] = [];
  failing = false;

  send(email: Email): Promise<void> {
    if (this.failing) return Promise.reject(new Error('offline'));
    this.sent.push(email);
    return Promise.resolve();
  }

  /** Último link enviado ao endereço informado. */
  linkFor(to: string): URL {
    const email = this.sent.findLast((message) => message.to === to);
    const link = email?.text.match(/https?:\/\/\S+/)?.[0];
    if (!link) throw new Error(`No link sent to ${to}`);
    return new URL(link);
  }
}

export function setTestEnv(overrides: Record<string, string> = {}): void {
  Object.assign(process.env, {
    DATABASE_URL: databaseUrl ?? 'postgresql://ordely:ordely@127.0.0.1:1/ordely',
    APP_URL,
    AUTH_SECRET: 'segredo-usado-somente-nos-testes-automatizados',
    DATA_ENCRYPTION_KEYS: 'teste:chave-de-dados-usada-somente-nos-testes',
    GOOGLE_CLIENT_ID: '',
    GOOGLE_CLIENT_SECRET: '',
    GMAIL_USER: '',
    GMAIL_APP_PASSWORD: '',
    RESEND_API_KEY: '',
    EMAIL_FROM: '',
    DATABASE_POOL_MAX: process.env['TEST_DATABASE_POOL_MAX'] ?? '10',
    ...overrides,
  });
}

export async function createTestApp(env: Record<string, string> = {}) {
  setTestEnv(env);
  const mailer = new MemoryMailer();
  const gmail = new MemoryGmail();
  const quoteFeed = new MemoryQuoteFeed();
  const mercadoPago = new MemoryMercadoPago();
  const infinitePay = new MemoryInfinitePay();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Mailer)
    .useValue(mailer)
    .overrideProvider(GmailTransport)
    .useValue(gmail)
    .overrideProvider(QuoteFeed)
    .useValue(quoteFeed)
    .overrideProvider(MercadoPagoApi)
    .useValue(mercadoPago)
    .overrideProvider(InfinitePayApi)
    .useValue(infinitePay)
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bodyParser: false });
  configureApp(app);
  await app.init();
  return {
    app,
    mailer,
    gmail,
    quoteFeed,
    mercadoPago,
    infinitePay,
    prisma: app.get(PrismaService),
  };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;

export async function resetDatabase(prisma: PrismaService): Promise<void> {
  forgetPlanCatalog();
  await prisma.$executeRawUnsafe(
    'TRUNCATE users, verifications, rate_limits, request_limits, market_quotes, organizations, audit_events, admin_access_log, api_metrics, platform_entries, plan_settings CASCADE',
  );
}

let clientCount = 0;

/** Um navegador: guarda cookies e envia a origem do web e um IP próprio. */
export function createClient({ app }: TestApp) {
  const agent = request.agent(app.getHttpServer());
  clientCount += 1;
  const ip = `10.${Math.floor(clientCount / 250)}.${clientCount % 250}.1`;
  agent.set('Origin', APP_URL).set('X-Forwarded-For', ip);
  return agent;
}

export type Client = ReturnType<typeof createClient>;

/** Cria a conta e confirma o e-mail, deixando o cliente autenticado. */
export async function signUp(context: TestApp, email: string): Promise<Client> {
  const client = createClient(context);
  await client
    .post('/api/v1/auth/sign-up/email')
    .send({ name: email.split('@')[0], email, password: PASSWORD, callbackURL: '/' })
    .expect(200);
  const link = context.mailer.linkFor(email);
  await client.get(`${link.pathname}${link.search}`).expect(302);
  return client;
}

export /** O código de 6 dígitos que o aplicativo autenticador mostraria agora (RFC 6238). */
function totpCode(uri: string, at = Date.now()): string {
  const secret = new URL(uri).searchParams.get('secret')!;
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const char of secret.replace(/=+$/, '')) {
    bits += alphabet.indexOf(char.toUpperCase()).toString(2).padStart(5, '0');
  }
  const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => Number.parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const hash = createHmac('sha1', key).update(counter).digest();
  const offset = hash[hash.length - 1]! & 0xf;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** Liga o segundo fator: a sessão que nasce da confirmação já pode administrar. */
export async function enableSecondFactor(client: Client): Promise<string> {
  const enabled = await client
    .post('/api/v1/auth/two-factor/enable')
    .send({ password: PASSWORD })
    .expect(200);
  const { totpURI } = enabled.body as { totpURI: string };
  await client
    .post('/api/v1/auth/two-factor/verify-totp')
    .send({ code: totpCode(totpURI) })
    .expect(200);
  return totpURI;
}

export async function createOrganization(client: Client, name: string): Promise<string> {
  const response = await client
    .post('/api/v1/organizations')
    .send({ name, baseCurrency: 'BRL' })
    .expect(201);
  return response.body.id as string;
}

export async function invite(
  context: TestApp,
  owner: Client,
  email: string,
  role: Role = 'seller',
): Promise<{ id: string; token: string }> {
  const response = await owner.post('/api/v1/invitations').send({ email, role }).expect(201);
  return { id: response.body.id, token: context.mailer.linkFor(email).hash.slice(1) };
}

/** Pessoa convidada que aceitou o convite. */
export async function addMember(
  context: TestApp,
  owner: Client,
  email: string,
  role: Role = 'seller',
): Promise<Client> {
  const { token } = await invite(context, owner, email, role);
  const client = await signUp(context, email);
  await client.post('/api/v1/invitations/accept').send({ token }).expect(204);
  return client;
}

/** Cria um registro pela API e devolve o identificador. */
export async function createResource(client: Client, path: string, body: object): Promise<string> {
  const response = await client.post(`/api/v1/${path}`).send(body).expect(201);
  return response.body.id as string;
}

export async function membershipIdOf(owner: Client, email: string): Promise<string> {
  const response = await owner.get('/api/v1/members').expect(200);
  const member = (response.body as { id: string; email: string }[]).find((m) => m.email === email);
  if (!member) throw new Error(`${email} is not a member`);
  return member.id;
}
