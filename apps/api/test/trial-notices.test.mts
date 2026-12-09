import { TRIAL_NOTICE_DAYS } from '@ordely/domain';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { TrialNoticeService } from '../src/modules/platform/trial-notice.service.js';
import {
  type Client,
  type TestApp,
  addMember,
  createOrganization,
  createTestApp,
  databaseUrl,
  resetDatabase,
  signUp,
} from './support/app.js';

const DAY = 24 * 60 * 60 * 1000;
const SECRET = 'segredo-do-agendamento-com-mais-de-32-caracteres';
const SUBJECT = /A primeira cobrança da Ordely/;

describe.skipIf(!databaseUrl)('aviso de primeira cobrança (E12)', () => {
  let context: TestApp;
  let notices: TrialNoticeService;
  let ana: Client;
  let organizationId: string;

  beforeAll(async () => {
    context = await createTestApp({ CRON_SECRET: SECRET });
    notices = context.app.get(TrialNoticeService);
  });
  beforeEach(async () => {
    vi.restoreAllMocks();
    await resetDatabase(context.prisma);
    context.mailer.sent.length = 0;
    ana = await signUp(context, 'ana@teste.dev');
    organizationId = await createOrganization(ana, 'Loja da Ana');
  });
  afterAll(() => context.app.close());

  const trial = (endsInDays: number) =>
    context.prisma.subscription.update({
      where: { organizationId },
      data: {
        plan: 'professional',
        status: 'trialing',
        trialEndsAt: new Date(Date.now() + endsInDays * DAY),
        trialNoticeFor: null,
      },
    });
  const run = (billingActive = true) => notices.run({ billingActive, now: new Date() });
  const noticesTo = (to: string) =>
    context.mailer.sent.filter((email) => email.to === to && SUBJECT.test(email.subject));

  it('avisa o Proprietário quando o teste está perto do fim, e só ele', async () => {
    await addMember(context, ana, 'bia@teste.dev', 'seller');
    await trial(2);

    expect(await run()).toEqual({ sent: 1, failed: 0 });

    const [email] = noticesTo('ana@teste.dev');
    expect(noticesTo('ana@teste.dev')).toHaveLength(1);
    expect(noticesTo('bia@teste.dev')).toHaveLength(0);
    expect(email?.text).toContain('Loja da Ana');
    expect(email?.text).toContain('Profissional');
    expect(email?.text).toContain('/configuracoes/plano');
  });

  it('não envia nada sem a cobrança ativa', async () => {
    await trial(2);

    expect(await run(false)).toEqual({ sent: 0, failed: 0 });

    expect(noticesTo('ana@teste.dev')).toHaveLength(0);
    const row = await context.prisma.subscription.findUniqueOrThrow({ where: { organizationId } });
    expect(row.trialNoticeFor).toBeNull();
  });

  it('manda um aviso por teste, mesmo que a rodada se repita', async () => {
    await trial(2);

    await run();
    expect(await run()).toEqual({ sent: 0, failed: 0 });
    await Promise.all([run(), run()]);

    expect(noticesTo('ana@teste.dev')).toHaveLength(1);
  });

  it('um teste novo, com outro fim, recebe outro aviso', async () => {
    await trial(2);
    await run();

    await context.prisma.subscription.update({
      where: { organizationId },
      data: { trialEndsAt: new Date(Date.now() + (TRIAL_NOTICE_DAYS - 1) * DAY) },
    });
    await run();

    expect(noticesTo('ana@teste.dev')).toHaveLength(2);
  });

  it('só avisa dentro da janela: nem cedo demais, nem depois do fim', async () => {
    await trial(TRIAL_NOTICE_DAYS + 4);
    expect(await run()).toEqual({ sent: 0, failed: 0 });

    await trial(-1);
    expect(await run()).toEqual({ sent: 0, failed: 0 });

    expect(noticesTo('ana@teste.dev')).toHaveLength(0);
  });

  it('só avisa quem está em teste', async () => {
    await trial(2);
    await context.prisma.subscription.update({
      where: { organizationId },
      data: { status: 'active' },
    });

    expect(await run()).toEqual({ sent: 0, failed: 0 });
    expect(noticesTo('ana@teste.dev')).toHaveLength(0);
  });

  it('se o envio falha, devolve a reserva e a próxima rodada tenta de novo', async () => {
    await trial(2);
    const send = vi.spyOn(context.mailer, 'send').mockRejectedValueOnce(new Error('sem rede'));

    expect(await run()).toEqual({ sent: 0, failed: 1 });
    const row = await context.prisma.subscription.findUniqueOrThrow({ where: { organizationId } });
    expect(row.trialNoticeFor).toBeNull();

    expect(await run()).toEqual({ sent: 1, failed: 0 });
    expect(send).toHaveBeenCalledTimes(2);
    expect(noticesTo('ana@teste.dev')).toHaveLength(1);
  });

  it('o aviso de uma loja nunca vai para outra', async () => {
    const beto = await signUp(context, 'beto@teste.dev');
    await createOrganization(beto, 'Loja do Beto');
    await trial(2);

    await run();

    expect(noticesTo('ana@teste.dev')).toHaveLength(1);
    expect(noticesTo('beto@teste.dev')).toHaveLength(0);
  });

  describe('a rota do agendamento', () => {
    const call = (authorization?: string) => {
      const req = request(context.app.getHttpServer()).post('/api/v1/billing/trial-notices');
      return authorization ? req.set('Authorization', authorization) : req;
    };

    it('recusa quem não traz o segredo', async () => {
      await call().expect(401);
      await call('Bearer errado').expect(401);
      await call(`Basic ${SECRET}`).expect(401);
    });

    it('aceita o segredo e, sem cobrança ativa, não envia nada', async () => {
      await trial(2);

      const response = await call(`Bearer ${SECRET}`).expect(200);

      expect(response.body).toEqual({ sent: 0, failed: 0 });
      expect(noticesTo('ana@teste.dev')).toHaveLength(0);
    });
  });
});

describe.skipIf(!databaseUrl)('aviso de primeira cobrança sem segredo configurado', () => {
  let context: TestApp;

  beforeAll(async () => {
    context = await createTestApp({ CRON_SECRET: '' });
  });
  afterAll(() => context.app.close());

  it('a rota não existe', async () => {
    await request(context.app.getHttpServer())
      .post('/api/v1/billing/trial-notices')
      .set('Authorization', `Bearer ${SECRET}`)
      .expect(404);
  });
});
