import {
  type CallHandler,
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  type NestInterceptor,
  NotFoundException,
  UseGuards,
  UseInterceptors,
  applyDecorators,
} from '@nestjs/common';
import { type Observable, from, mergeMap } from 'rxjs';
import { ENV, type Env } from '../../infrastructure/env.js';
import { PrismaService } from '../../infrastructure/prisma.service.js';
import { type AuthenticatedRequest, NoTenant } from './access.js';

/** Quanto vale a confirmação do segundo fator para administrar. */
export const ADMIN_SESSION_HOURS = 12;

/** Quem cuida da plataforma: um e-mail da lista de `PLATFORM_ADMIN_EMAILS`, já verificado. */
export const isPlatformAdmin = (env: Env, user: { email: string; emailVerified?: boolean }) =>
  user.emailVerified === true && env.PLATFORM_ADMIN_EMAILS.includes(user.email.toLowerCase());

/**
 * Para os outros, estas rotas não existem: respondem `404`, como um recurso de outra loja. Quem
 * administra ainda precisa ter entrado nesta sessão com o segundo fator, há poucas horas; senha
 * sozinha ou a entrada pelo Google não bastam. Entram sem loja ativa, porque quem administra a
 * plataforma não opera nenhuma.
 */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(@Inject(ENV) private readonly env: Env) {}

  canActivate(context: ExecutionContext): boolean {
    const { auth } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!auth || !isPlatformAdmin(this.env, auth.user)) throw new NotFoundException();
    const verifiedAt = auth.mfaVerifiedAt?.getTime() ?? 0;
    const fresh = Date.now() - verifiedAt < ADMIN_SESSION_HOURS * 60 * 60 * 1000;
    if (auth.user.twoFactorEnabled && fresh) return true;
    throw new ForbiddenException({
      code: 'ADMIN_MFA_REQUIRED',
      message: 'Entre com a senha e o código de verificação em duas etapas para administrar.',
    });
  }
}

/**
 * Registra cada consulta administrativa antes de respondê-la: sem registro, sem dados. As
 * alterações são registradas pelo próprio serviço, na mesma transação, com o antes e o depois.
 */
@Injectable()
export class AdminAccessInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (request.method !== 'GET' || !request.auth) return next.handle();
    const route = (request.route as { path?: string } | undefined)?.path ?? 'unmatched';
    const { organizationId } = request.params;
    return from(
      this.prisma.adminAccessLog.create({
        data: {
          actorUserId: request.auth.user.id,
          action: `GET ${route}`,
          targetOrganizationId: typeof organizationId === 'string' ? organizationId : null,
        },
      }),
    ).pipe(mergeMap(() => next.handle()));
  }
}

export const PlatformAdmin = () =>
  applyDecorators(
    NoTenant(),
    UseGuards(PlatformAdminGuard),
    UseInterceptors(AdminAccessInterceptor),
  );
