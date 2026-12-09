import { z } from 'zod';

const optionalSecret = z
  .string()
  .optional()
  .transform((value) => value || undefined);

/**
 * `id:segredo` separados por vírgula; a primeira cifra o que é gravado agora (secret-box.ts).
 * Cada segredo com 32 caracteres ou mais, e cada id uma vez só.
 */
const encryptionKeys = z
  .string()
  .optional()
  .transform((value, context) => {
    const keys = (value ?? '')
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => {
        const colon = entry.indexOf(':');
        return { id: entry.slice(0, colon), secret: entry.slice(colon + 1) };
      });
    const valid = keys.every((key) => /^[a-z0-9]{1,16}$/i.test(key.id) && key.secret.length >= 32);
    if (!valid || new Set(keys.map((key) => key.id)).size !== keys.length) {
      context.addIssue({
        code: 'custom',
        message: 'Use id:segredo, com ids diferentes e segredos de 32 caracteres ou mais.',
      });
      return z.NEVER;
    }
    return keys;
  });

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().positive().default(3001),
    // Definida por provedores de hospedagem; tem prioridade sobre API_PORT.
    PORT: z.coerce.number().int().positive().optional(),
    DATABASE_URL: z.string().min(1),
    // O banco embutido do desenvolvimento aceita uma consulta por vez: usar 1 com ele.
    DATABASE_POOL_MAX: z.coerce.number().int().positive().default(10),
    // Endereço público do web. Origem confiável e base dos links enviados por e-mail.
    APP_URL: z.url().default('http://localhost:3000'),
    AUTH_SECRET: z.string().min(32),
    // Chaves dos dados cifrados (senhas de app, tokens de provedor, códigos dos links), separadas
    // do segredo das sessões para uma troca não derrubar a outra (OPERATIONS, "Trocar as chaves").
    DATA_ENCRYPTION_KEYS: encryptionKeys,
    GOOGLE_CLIENT_ID: optionalSecret,
    GOOGLE_CLIENT_SECRET: optionalSecret,
    // Remetente padrão: uma conta Gmail com senha de app. Tem prioridade sobre o Resend.
    GMAIL_USER: optionalSecret,
    // O Google mostra a senha em blocos de quatro: os espaços são ignorados.
    GMAIL_APP_PASSWORD: optionalSecret.transform((value) => value?.replace(/\s/g, '')),
    // Alternativa pelo Resend, que exige domínio. Sem nenhum provedor, produção não envia.
    RESEND_API_KEY: optionalSecret,
    EMAIL_FROM: optionalSecret,
    // Erros 500 vão para o Sentry. Sem o DSN, nada sai daqui (OPERATIONS, "Acompanhar o serviço").
    SENTRY_DSN: optionalSecret,
    // O aplicativo da Ordely no Mercado Pago, para a loja conectar a própria conta (ROADMAP E11).
    MERCADOPAGO_CLIENT_ID: optionalSecret,
    MERCADOPAGO_CLIENT_SECRET: optionalSecret,
    // Segredo do agendamento diário (GitHub Actions) que dispara os avisos de cobrança. Sem ele, a
    // rota responde 404. Mínimo de 32 caracteres.
    CRON_SECRET: optionalSecret.refine((value) => value === undefined || value.length >= 32, {
      message: 'CRON_SECRET precisa ter 32 caracteres ou mais.',
    }),
    // Quem cuida da plataforma e vê a administração das assinaturas: e-mails separados por vírgula.
    PLATFORM_ADMIN_EMAILS: optionalSecret.transform((value) =>
      (value ?? '')
        .split(',')
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean),
    ),
  })
  .refine((env) => Boolean(env.GOOGLE_CLIENT_ID) === Boolean(env.GOOGLE_CLIENT_SECRET), {
    path: ['GOOGLE_CLIENT_SECRET'],
    message: 'Defina as duas credenciais do Google ou nenhuma.',
  })
  .refine((env) => Boolean(env.GMAIL_USER) === Boolean(env.GMAIL_APP_PASSWORD), {
    path: ['GMAIL_APP_PASSWORD'],
    message: 'Defina o endereço do Gmail e a senha de app, ou nenhum dos dois.',
  })
  .refine((env) => Boolean(env.MERCADOPAGO_CLIENT_ID) === Boolean(env.MERCADOPAGO_CLIENT_SECRET), {
    path: ['MERCADOPAGO_CLIENT_SECRET'],
    message: 'Defina as duas credenciais do Mercado Pago ou nenhuma.',
  })
  .refine((env) => Boolean(env.RESEND_API_KEY) === Boolean(env.EMAIL_FROM), {
    path: ['EMAIL_FROM'],
    message: 'Defina a chave do Resend e o remetente, ou nenhum dos dois.',
  })
  // Em produção, um endereço local denunciaria configuração esquecida.
  .refine((env) => env.NODE_ENV !== 'production' || new URL(env.APP_URL).protocol === 'https:', {
    path: ['APP_URL'],
    message: 'Em produção, o endereço do web precisa usar HTTPS.',
  });

export type Env = z.infer<typeof envSchema>;

export const ENV = Symbol('ENV');

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // Na Vercel, o endereço de produção já é conhecido pela plataforma.
  const vercelDomain = source['VERCEL_PROJECT_PRODUCTION_URL'];
  const appUrl = source['APP_URL'] || (vercelDomain ? `https://${vercelDomain}` : undefined);
  const parsed = envSchema.safeParse({ ...source, APP_URL: appUrl });
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Invalid environment configuration: ${fields}`);
  }
  return parsed.data;
}
