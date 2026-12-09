import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
  UseGuards,
  applyDecorators,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from './access.js';
import { PrismaService } from '../../infrastructure/prisma.service.js';

export interface RequestLimitRule {
  /** Nome da contagem; rotas com o mesmo nome dividem o limite. */
  readonly bucket: string;
  readonly max: number;
  readonly windowSeconds: number;
  /** Quem é contado: o endereço de origem (padrão) ou a pessoa da sessão. */
  readonly by?: 'ip' | 'user';
}

const RULE = Symbol('REQUEST_LIMIT');

/**
 * O IP de quem chama: a **última** entrada do `X-Forwarded-For`, a que o proxy mais próximo
 * acrescentou. O que o cliente escreve fica à esquerda e é ignorado, então mudar o cabeçalho a cada
 * tentativa não escapa do limite. Na Vercel o cabeçalho vem com uma entrada só, e o valor é o mesmo.
 */
export function clientAddress(request: Request): string {
  const forwarded = request.headers['x-forwarded-for'];
  const header = Array.isArray(forwarded) ? forwarded.join(',') : forwarded;
  const last = header?.split(',').at(-1)?.trim();
  return last || request.socket.remoteAddress || 'desconhecido';
}

/** A chave guardada no banco: a rota e um hash de quem chama, nunca o IP puro. */
export function limitKey(bucket: string, who: string): string {
  return `${bucket}:${createHash('sha256').update(who).digest('base64url').slice(0, 22)}`;
}

/**
 * Conta as requisições no banco, para valer entre instâncias. A contagem e a virada da janela
 * são uma consulta só: requisições juntas não furam o limite.
 */
@Injectable()
export class RequestLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.get<RequestLimitRule | undefined>(RULE, context.getHandler());
    if (!rule) return true;
    const http = context.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    const who =
      rule.by === 'user' && request.auth ? `user:${request.auth.user.id}` : clientAddress(request);
    const key = limitKey(rule.bucket, who);
    const [usage] = await this.prisma.$queryRaw<{ count: number; elapsed: number }[]>`
      INSERT INTO request_limits (key, window_started_at, count) VALUES (${key}, now(), 1)
      ON CONFLICT (key) DO UPDATE SET
        count = CASE
          WHEN request_limits.window_started_at > now() - make_interval(secs => ${rule.windowSeconds})
          THEN request_limits.count + 1 ELSE 1 END,
        window_started_at = CASE
          WHEN request_limits.window_started_at > now() - make_interval(secs => ${rule.windowSeconds})
          THEN request_limits.window_started_at ELSE now() END
      RETURNING count, extract(epoch FROM now() - window_started_at)::float8 AS elapsed`;
    // De vez em quando, apaga as contagens velhas; nenhuma janela passa de um dia.
    if (Math.random() < 0.01) {
      await this.prisma.$executeRaw`
        DELETE FROM request_limits WHERE window_started_at < now() - interval '1 day'`;
    }
    const used = usage?.count ?? 1;
    if (used <= rule.max) return true;
    const wait = Math.max(1, Math.ceil(rule.windowSeconds - (usage?.elapsed ?? 0)));
    http.getResponse<Response>().setHeader('Retry-After', String(wait));
    throw new HttpException(
      {
        code: 'TOO_MANY_REQUESTS',
        message: `Muitas tentativas. Tente de novo em ${wait} segundos.`,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

/** Limita quantas vezes a rota é chamada por janela (ARCHITECTURE.md §6). */
export const LimitRequests = (rule: RequestLimitRule) =>
  applyDecorators(SetMetadata(RULE, rule), UseGuards(RequestLimitGuard));
