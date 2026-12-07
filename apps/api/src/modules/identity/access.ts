import {
  type ExecutionContext,
  SetMetadata,
  applyDecorators,
  createParamDecorator,
} from '@nestjs/common';
import type { Permission } from '@ordely/domain';
import type { Request } from 'express';

export const IS_PUBLIC = 'ordely:public';
export const NO_TENANT = 'ordely:no-tenant';
export const PERMISSIONS = 'ordely:permissions';
export const API_KEY_AUTH = 'ordely:api-key';
export const WEBHOOK = 'ordely:webhook';

/** Rota sem sessão. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/**
 * Rota para o site do vendedor, autenticada por chave de API no lugar de sessão (o guarda da
 * rota faz isso). Sem origem do navegador: quem chama é um servidor.
 */
export const ApiKeyAuth = () =>
  applyDecorators(SetMetadata(IS_PUBLIC, true), SetMetadata(API_KEY_AUTH, true));
/**
 * Aviso de um provedor de pagamento: sem sessão nem origem de navegador. Nada do corpo é
 * confiável; o serviço confere cada aviso direto no provedor antes de gravar.
 */
export const Webhook = () =>
  applyDecorators(SetMetadata(IS_PUBLIC, true), SetMetadata(WEBHOOK, true));
/** Exige sessão, mas não uma organização ativa. */
export const NoTenant = () => SetMetadata(NO_TENANT, true);
/**
 * Quem pode chamar a rota: basta uma das permissões. Toda rota de organização declara; sem
 * declaração, ninguém entra.
 */
export const Requires = (...permissions: [Permission, ...Permission[]]) =>
  SetMetadata(PERMISSIONS, permissions);

export interface AuthenticatedSession {
  readonly sessionId: string;
  readonly activeOrganizationId: string | null;
  /** Quando o segundo fator foi confirmado nesta sessão, se foi. */
  readonly mfaVerifiedAt: Date | null;
  readonly user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    twoFactorEnabled?: boolean | null | undefined;
  };
}

export type AuthenticatedRequest = Request & { auth?: AuthenticatedSession };

export const CurrentSession = createParamDecorator(
  (_: unknown, context: ExecutionContext): AuthenticatedSession => {
    const { auth } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!auth) throw new Error('CurrentSession used on a public route');
    return auth;
  },
);
