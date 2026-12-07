import { PASSWORD_MIN_LENGTH } from '@ordely/contracts';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { twoFactor } from 'better-auth/plugins/two-factor';
import { actionEmail } from '../../infrastructure/email-template.js';
import type { Env } from '../../infrastructure/env.js';
import type { Mailer } from '../../infrastructure/mailer.js';
import type { PrismaService } from '../../infrastructure/prisma.service.js';

export const AUTH_BASE_PATH = '/api/v1/auth';

export const LAST_OWNER_MESSAGE =
  'Nenhuma outra pessoa é Proprietário de uma das suas lojas. Passe o perfil a alguém ou peça a exclusão da loja antes.';

/** A pessoa é o único Proprietário ativo de alguma loja: sair deixaria a loja sem dono. */
export async function isLastOwner(
  prisma: Pick<PrismaService, 'membership'>,
  userId: string,
): Promise<boolean> {
  const owned = await prisma.membership.findMany({
    where: { userId, role: 'owner', deactivatedAt: null },
    select: { organizationId: true },
  });
  for (const { organizationId } of owned) {
    const others = await prisma.membership.count({
      where: { organizationId, role: 'owner', deactivatedAt: null, userId: { not: userId } },
    });
    if (others === 0) return true;
  }
  return false;
}
export const AUTH = Symbol('AUTH');

const DAY_IN_SECONDS = 60 * 60 * 24;

/** A sessão parada expira em 7 dias; o uso a renova, no máximo uma vez por dia. */
export const SESSION_IDLE_DAYS = 7;
/** Mesmo em uso, a sessão acaba 30 dias depois da entrada (o `SessionGuard` a apaga). */
export const SESSION_MAX_DAYS = 30;

export function sessionOutlived(createdAt: Date, now = new Date()): boolean {
  return now.getTime() - createdAt.getTime() > SESSION_MAX_DAYS * DAY_IN_SECONDS * 1000;
}

/** As rotas que só respondem bem com o código do segundo fator na mão. */
const SECOND_FACTOR_PATHS = new Set(['/two-factor/verify-totp', '/two-factor/verify-backup-code']);

export function createAuth(env: Env, prisma: PrismaService, mailer: Mailer) {
  return betterAuth({
    appName: 'Ordely',
    baseURL: env.APP_URL,
    basePath: AUTH_BASE_PATH,
    secret: env.AUTH_SECRET,
    trustedOrigins: [env.APP_URL],
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    telemetry: { enabled: false },
    advanced: {
      cookiePrefix: 'ordely',
      // Os IDs UUID v7 são gerados pelo Prisma, como nas demais tabelas.
      database: { generateId: false },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, url }) =>
        mailer.send(
          actionEmail(env.APP_URL, {
            to: user.email,
            subject: 'Redefinir sua senha da Ordely',
            title: 'Escolha uma nova senha',
            message: 'Recebemos um pedido para trocar a senha da sua conta.',
            details: [{ label: 'Conta', value: user.email }],
            action: { label: 'Criar nova senha', url },
            note: 'O link vale por 1 hora. Se você não pediu, ignore esta mensagem: sua senha continua a mesma.',
          }),
        ),
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: ({ user, url }) =>
        mailer.send(
          actionEmail(env.APP_URL, {
            to: user.email,
            subject: 'Confirme seu e-mail na Ordely',
            title: 'Confirme seu e-mail',
            message: 'Falta só este passo para ativar sua conta.',
            details: [{ label: 'Conta', value: user.email }],
            action: { label: 'Confirmar e-mail', url },
            note: 'O link vale por 1 hora. Se você não criou uma conta na Ordely, ignore esta mensagem.',
          }),
        ),
    },
    // Excluir a própria conta (LGPD): o pedido manda um link ao e-mail, e só o link apaga. Quem é
    // o único Proprietário de uma loja passa o perfil a outra pessoa ou pede a exclusão da loja.
    user: {
      deleteUser: {
        enabled: true,
        deleteTokenExpiresIn: 60 * 60,
        sendDeleteAccountVerification: ({ user, url }) =>
          mailer.send(
            actionEmail(env.APP_URL, {
              to: user.email,
              subject: 'Confirme a exclusão da sua conta na Ordely',
              title: 'Excluir sua conta',
              message:
                'Recebemos um pedido para excluir sua conta. Seu nome, e-mail, senha e acessos são apagados, e você sai de todas as lojas. Os registros das lojas continuam com elas.',
              details: [{ label: 'Conta', value: user.email }],
              action: { label: 'Excluir minha conta', url },
              note: 'O link vale por 1 hora. Se você não pediu, ignore esta mensagem: nada muda.',
            }),
          ),
        beforeDelete: async (user) => {
          if (await isLastOwner(prisma, user.id)) {
            throw new APIError('BAD_REQUEST', { code: 'LAST_OWNER', message: LAST_OWNER_MESSAGE });
          }
          const memberships = await prisma.membership.findMany({
            where: { userId: user.id, deactivatedAt: null },
            select: { organizationId: true },
          });
          // Fica na história de cada loja que a pessoa saiu; o nome e o e-mail, não.
          for (const { organizationId } of memberships) {
            await prisma.auditEvent.create({
              data: {
                organizationId,
                actorUserId: user.id,
                action: 'member.account_deleted',
                entityType: 'user',
                entityId: user.id,
              },
            });
          }
        },
      },
    },
    // O vínculo automático com o Google exige que o e-mail local já esteja verificado (padrão
    // da biblioteca), o que impede alguém de "pré-registrar" o e-mail de outra pessoa.
    socialProviders:
      env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
        ? {
            google: {
              clientId: env.GOOGLE_CLIENT_ID,
              clientSecret: env.GOOGLE_CLIENT_SECRET,
              prompt: 'select_account',
            },
          }
        : {},
    session: {
      expiresIn: SESSION_IDLE_DAYS * DAY_IN_SECONDS,
      updateAge: DAY_IN_SECONDS,
      additionalFields: {
        activeOrganizationId: { type: 'string', required: false, input: false },
        mfaVerifiedAt: { type: 'date', required: false, input: false },
      },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session, context) => {
            const membership = await prisma.membership.findFirst({
              where: { userId: session.userId, deactivatedAt: null },
              orderBy: { createdAt: 'asc' },
            });
            return {
              data: {
                ...session,
                activeOrganizationId: membership?.organizationId,
                // Nunca herdado de outra sessão: vale só para a que o código acabou de abrir.
                mfaVerifiedAt: SECOND_FACTOR_PATHS.has(context?.path ?? '') ? new Date() : null,
              },
            };
          },
        },
      },
    },
    // Segundo fator opcional: aplicativo autenticador e códigos de reserva. Vale para entrar com
    // senha; quem entra com o Google usa a verificação em duas etapas do Google.
    plugins: [twoFactor({ issuer: 'Ordely' })],
    // Contador no banco, compartilhado entre instâncias (ARCHITECTURE.md §6).
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
        '/sign-up/email': { window: 60, max: 5 },
        '/request-password-reset': { window: 300, max: 3 },
        '/send-verification-email': { window: 300, max: 3 },
        '/change-password': { window: 300, max: 5 },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
