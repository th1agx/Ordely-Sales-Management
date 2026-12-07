import type { ServerResponse } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { LOGO_MAX_BYTES, LOGO_TYPES } from '@ordely/contracts';
import { toNodeHandler } from 'better-auth/node';
import { PrismaService } from './infrastructure/prisma.service.js';
import { requestMetrics } from './infrastructure/request-metrics.js';
import { TenantContext } from './infrastructure/tenant-context.js';
import { AUTH, AUTH_BASE_PATH, type Auth } from './modules/identity/auth.js';

export const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

/**
 * Configuração HTTP compartilhada pela aplicação e pelos testes. A aplicação precisa ser
 * criada com `bodyParser: false`.
 */
export function configureApp(app: NestExpressApplication): void {
  app.disable('x-powered-by');
  // Antes de tudo, para valer também nas rotas da Better Auth. As respostas são dados
  // privados: nada de cache, de adivinhar o tipo ou de aparecer dentro de outra página.
  app.use((_request: unknown, response: ServerResponse, next: () => void) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.setHeader(name, value);
    next();
  });
  // Também antes de tudo: o console conta o que a API recusa, não só o que ela atende.
  app.use(requestMetrics(app.get(PrismaService)));
  // A Better Auth lê o corpo bruto: o handler dela vem antes do parser de JSON.
  app
    .getHttpAdapter()
    .getInstance()
    .all(`${AUTH_BASE_PATH}/{*path}`, toNodeHandler(app.get<Auth>(AUTH)));
  app.useBodyParser('json', { limit: '100kb' });
  // A logo da loja chega como o próprio arquivo, com um teto próprio.
  app.useBodyParser('raw', { type: [...LOGO_TYPES], limit: LOGO_MAX_BYTES });
  // Depois do parser, para o contexto assíncrono não se perder na leitura do corpo.
  const tenant = app.get(TenantContext);
  app.use((_request: unknown, _response: unknown, next: () => void) => tenant.run(next));
  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();
}
