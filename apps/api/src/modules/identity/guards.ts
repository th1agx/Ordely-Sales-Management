import {
  type CanActivate,
  ConflictException,
  type ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type Permission, can, canAny, planAllows } from '@ordely/domain';
import { fromNodeHeaders } from 'better-auth/node';
import type { Response } from 'express';
import { ENV, type Env } from '../../infrastructure/env.js';
import { PrismaService } from '../../infrastructure/prisma.service.js';
import { TenantContext } from '../../infrastructure/tenant-context.js';
import {
  API_KEY_AUTH,
  type AuthenticatedRequest,
  IS_PUBLIC,
  NO_TENANT,
  PERMISSIONS,
  WEBHOOK,
} from './access.js';
import { AUTH, type Auth, sessionOutlived } from './auth.js';
import { loadAccess } from './subscription-access.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const metadata = <T>(reflector: Reflector, key: string, context: ExecutionContext) =>
  reflector.getAllAndOverride<T | undefined>(key, [context.getHandler(), context.getClass()]);

/** Proteção contra CSRF: escrita só a partir da origem do web. */
@Injectable()
export class OriginGuard implements CanActivate {
  private readonly allowedOrigin: string;

  constructor(
    @Inject(ENV) env: Env,
    private readonly reflector: Reflector,
  ) {
    this.allowedOrigin = new URL(env.APP_URL).origin;
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (SAFE_METHODS.has(request.method)) return true;
    // Um servidor com chave de API não tem origem de navegador; sem sessão, não há o que forjar.
    if (metadata<boolean>(this.reflector, API_KEY_AUTH, context)) return true;
    if (metadata<boolean>(this.reflector, WEBHOOK, context)) return true;
    if (request.headers.origin === this.allowedOrigin) return true;
    throw new ForbiddenException({ code: 'INVALID_ORIGIN', message: 'Origem não permitida.' });
  }
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(AUTH) private readonly auth: Auth,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (metadata<boolean>(this.reflector, IS_PUBLIC, context)) return true;
    const http = context.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    const { response: result, headers } = await this.auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
      returnHeaders: true,
    });
    // Limite absoluto: a sessão que passou do prazo some do banco, e a pessoa entra de novo.
    if (result && sessionOutlived(new Date(result.session.createdAt))) {
      await this.prisma.session.deleteMany({ where: { id: result.session.id } });
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Sua sessão expirou. Entre de novo.',
      });
    }
    // Repassa a renovação do cookie quando a biblioteca estende a sessão.
    const cookies = headers?.getSetCookie() ?? [];
    if (cookies.length > 0) http.getResponse<Response>().append('Set-Cookie', cookies);
    if (!result) {
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Entre para continuar.',
      });
    }
    request.auth = {
      sessionId: result.session.id,
      activeOrganizationId: result.session.activeOrganizationId ?? null,
      mfaVerifiedAt: result.session.mfaVerifiedAt ?? null,
      user: result.user,
    };
    await this.markSeen(result.user.id);
    return true;
  }

  /**
   * Último uso e dia de uso, para o console da plataforma. Escreve no máximo uma vez por hora (ou
   * na virada do dia em São Paulo); falhar aqui não pode derrubar a requisição.
   */
  private async markSeen(userId: string): Promise<void> {
    await this.prisma.$executeRaw`
      WITH seen AS (
        UPDATE users SET last_seen_at = now()
        WHERE id = ${userId}::uuid AND (
          last_seen_at IS NULL OR last_seen_at < now() - interval '1 hour'
          OR (last_seen_at AT TIME ZONE 'America/Sao_Paulo')::date
             < (now() AT TIME ZONE 'America/Sao_Paulo')::date
        )
        RETURNING id
      )
      INSERT INTO user_activity_days (user_id, day)
      SELECT id, (now() AT TIME ZONE 'America/Sao_Paulo')::date FROM seen
      ON CONFLICT DO NOTHING`.catch(() => undefined);
  }
}

/** Resolve a organização a partir da sessão, nunca de um dado enviado pelo cliente. */
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContext,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (metadata<boolean>(this.reflector, IS_PUBLIC, context)) return true;
    if (metadata<boolean>(this.reflector, NO_TENANT, context)) return true;
    const { auth } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const organizationId = auth?.activeOrganizationId;
    const membership =
      auth && organizationId
        ? await this.prisma.membership.findUnique({
            where: { organizationId_userId: { organizationId, userId: auth.user.id } },
          })
        : null;
    if (!membership || membership.deactivatedAt) {
      throw new ConflictException({
        code: 'NO_ACTIVE_ORGANIZATION',
        message: 'Escolha ou crie uma organização.',
      });
    }
    this.tenant.set({
      organizationId: membership.organizationId,
      userId: membership.userId,
      role: membership.role,
      access: await loadAccess(this.prisma, membership.organizationId),
    });
    return true;
  }
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenant: TenantContext,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    if (metadata<boolean>(this.reflector, IS_PUBLIC, context)) return true;
    if (metadata<boolean>(this.reflector, NO_TENANT, context)) return true;
    const needed = metadata<Permission[]>(this.reflector, PERMISSIONS, context);
    const { role, access } = this.tenant.require();
    // Falha fechada: uma rota sem declaração não é liberada por esquecimento.
    if (needed && canAny(role, needed)) {
      if (needed.some((permission) => can(role, permission) && planAllows(access, permission))) {
        return true;
      }
      // O perfil permite, mas o plano da loja não inclui o recurso.
      throw new HttpException(
        { code: 'PLAN_FEATURE', message: 'O plano da loja não inclui este recurso.' },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
    throw new ForbiddenException({
      code: 'FORBIDDEN',
      message: 'Seu perfil não permite fazer isso.',
    });
  }
}

/**
 * Loja com a assinatura vencida só lê (PRODUCT §6.12): toda escrita é recusada, e nada é apagado.
 * Vem depois das permissões, para quem não pode nada continuar recebendo `403`.
 */
@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenant: TenantContext,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    if (metadata<boolean>(this.reflector, IS_PUBLIC, context)) return true;
    if (metadata<boolean>(this.reflector, NO_TENANT, context)) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (SAFE_METHODS.has(request.method)) return true;
    if (this.tenant.require().access.mode === 'read_only') throw readOnly();
    return true;
  }
}

export const readOnly = () =>
  new HttpException(
    {
      code: 'SUBSCRIPTION_READ_ONLY',
      message:
        'A assinatura da loja venceu: ela só pode ser lida. Regularize para voltar a registrar.',
    },
    HttpStatus.PAYMENT_REQUIRED,
  );
