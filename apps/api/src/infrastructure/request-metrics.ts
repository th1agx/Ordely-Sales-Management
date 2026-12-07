import type { IncomingMessage, ServerResponse } from 'node:http';
import type { PrismaService } from './prisma.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Prazos prometidos na política de privacidade e no ADMIN_CONSOLE §4: requisições 180 dias (90 e
 * os 90 de comparação), atividade diária 13 meses.
 */
export async function discardExpired(prisma: PrismaService, now = new Date()): Promise<void> {
  const before = (days: number) => new Date(now.getTime() - days * DAY_MS);
  await Promise.all([
    prisma.apiMetric.deleteMany({ where: { hour: { lt: before(180) } } }),
    prisma.userActivityDay.deleteMany({ where: { day: { lt: before(396) } } }),
  ]);
}

type Request = IncomingMessage & { route?: { path?: unknown }; baseUrl?: string };

/**
 * Soma cada requisição no balde da hora, pela rota como foi declarada (`/orders/:id`), nunca pelo
 * endereço pedido. Grava depois de responder: não atrasa ninguém.
 * ponytail: numa função serverless uma amostra pode se perder; se as contagens ficarem abaixo
 * das do log da Vercel, gravar antes de responder.
 */
export function requestMetrics(prisma: PrismaService) {
  return (request: Request, response: ServerResponse, next: () => void) => {
    const startedAt = Date.now();
    response.once('finish', () => {
      const ms = Date.now() - startedAt;
      const path = request.route?.path;
      const route = typeof path === 'string' ? path : 'sem rota';
      const statusClass = Math.floor(response.statusCode / 100);
      const under = (limit: number) => (ms < limit ? 1 : 0);
      void prisma.$executeRaw`
        INSERT INTO api_metrics
          (hour, method, route, status_class, count, total_ms,
           under_100, under_300, under_1000, under_3000)
        VALUES (date_trunc('hour', now()), ${request.method ?? 'GET'}, ${route}, ${statusClass}::int,
          1, ${ms}::bigint, ${under(100)}::int, ${under(300)}::int, ${under(1000)}::int,
          ${under(3000)}::int)
        ON CONFLICT (hour, method, route, status_class) DO UPDATE SET
          count = api_metrics.count + 1,
          total_ms = api_metrics.total_ms + excluded.total_ms,
          under_100 = api_metrics.under_100 + excluded.under_100,
          under_300 = api_metrics.under_300 + excluded.under_300,
          under_1000 = api_metrics.under_1000 + excluded.under_1000,
          under_3000 = api_metrics.under_3000 + excluded.under_3000`.catch(() => undefined);
      // O prazo vale mesmo que ninguém abra o console.
      if (Math.random() < 0.001) void discardExpired(prisma).catch(() => undefined);
    });
    next();
  };
}
