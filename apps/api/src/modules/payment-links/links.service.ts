import { createHash, randomBytes } from 'node:crypto';
import {
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PaymentLinkDto, PaymentLinkInput } from '@ordely/contracts';
import {
  MIN_LINK_AMOUNT_MINOR,
  type PaymentProvider,
  hasFeature,
  tonLinkUrl,
} from '@ordely/domain';
import { ENV, type Env } from '../../infrastructure/env.js';
import { keyRingOf, open, seal } from '../../infrastructure/secret-box.js';
import { TenantContext } from '../../infrastructure/tenant-context.js';
import { TENANT_PRISMA, type TenantPrisma } from '../../infrastructure/tenant-prisma.js';
import { ValidationFailed } from '../../infrastructure/zod.pipe.js';
import { AuditLog } from '../platform/audit-log.service.js';
import { providerMissing } from './connections.js';

const PURPOSE = 'payment-link';

/** Letras e números, sem os que se confundem (0/O, 1/l/I): o link é lido e às vezes ditado. */
const TOKEN_ALPHABET = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TOKEN_LENGTH = 12;

/** 12 sinais de 57: cerca de 70 bits, impossível de adivinhar, e curto para mandar no WhatsApp. */
export function newLinkToken(): string {
  let token = '';
  while (token.length < TOKEN_LENGTH) {
    for (const byte of randomBytes(TOKEN_LENGTH * 2)) {
      // Descarta o que passaria do último múltiplo do alfabeto, para não favorecer nenhum sinal.
      if (byte < 256 - (256 % TOKEN_ALPHABET.length) && token.length < TOKEN_LENGTH) {
        token += TOKEN_ALPHABET[byte % TOKEN_ALPHABET.length];
      }
    }
  }
  return token;
}

/** Só o hash acha o link: quem lê o banco não abre a página de ninguém. */
export const hashLinkToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Todos os provedores recebem em reais. */
export const LINK_CURRENCY = 'BRL';

/** O link de pagamento de um pedido, para quem registra pagamentos. */
@Injectable()
export class PaymentLinksService {
  constructor(
    @Inject(TENANT_PRISMA) private readonly prisma: TenantPrisma,
    private readonly tenant: TenantContext,
    private readonly audit: AuditLog,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async get(
    orderId: string,
  ): Promise<{ link: PaymentLinkDto | null; provider: PaymentProvider | null }> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId },
      select: { id: true },
    });
    if (!order) throw new NotFoundException();
    const link = await this.prisma.paymentLink.findFirst({ where: { orderId, revokedAt: null } });
    const { activePaymentProvider } = await this.prisma.organization.findFirstOrThrow({
      select: { activePaymentProvider: true },
    });
    return {
      link: link ? await this.toDto(link) : null,
      provider: activePaymentProvider as PaymentProvider | null,
    };
  }

  /** Cria o link, trocando o anterior: o endereço antigo para de funcionar. */
  async create(
    orderId: string,
    input: PaymentLinkInput,
  ): Promise<{ link: PaymentLinkDto; provider: PaymentProvider }> {
    const { organizationId, userId, access } = this.tenant.require();
    if (!hasFeature(access, 'paymentLink')) {
      throw new HttpException(
        { code: 'PLAN_FEATURE', message: 'O plano da loja não inclui o link de pagamento.' },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
    const amountMinor = input.amountMinor ? BigInt(input.amountMinor) : null;
    const token = newLinkToken();

    const link = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({ where: { id: orderId } });
      if (!order) throw new NotFoundException();
      const { activePaymentProvider } = await tx.organization.findFirstOrThrow({
        select: { activePaymentProvider: true },
      });
      if (!activePaymentProvider) throw providerMissing();
      if (order.lifecycle !== 'confirmed') {
        throw new ConflictException({
          code: 'ORDER_NOT_PAYABLE',
          message: 'Só pedidos confirmados recebem pagamento.',
        });
      }
      if (order.currency !== LINK_CURRENCY) {
        throw new ConflictException({
          code: 'PAYMENT_LINK_CURRENCY',
          message: 'O link de pagamento recebe só em reais.',
        });
      }
      const balance = order.totalMinor - order.paidMinor;
      if (balance < MIN_LINK_AMOUNT_MINOR) {
        throw new ConflictException({
          code: 'PAYMENT_LINK_NOTHING_DUE',
          message: 'O pedido não tem saldo a receber pelo link (o mínimo é R$ 1,00).',
        });
      }
      if (amountMinor !== null && (amountMinor < MIN_LINK_AMOUNT_MINOR || amountMinor > balance)) {
        throw new ValidationFailed([
          { path: 'amountMinor', message: 'O valor precisa ser de R$ 1,00 até o saldo do pedido.' },
        ]);
      }
      let externalUrl: string | null = null;
      if (activePaymentProvider === 'ton') {
        externalUrl = tonLinkUrl(input.externalUrl ?? '');
        if (!externalUrl) {
          throw new ValidationFailed([
            { path: 'externalUrl', message: 'Cole o link de pagamento criado no app do Ton.' },
          ]);
        }
      }
      await tx.paymentLink.updateMany({
        where: { orderId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      const created = await tx.paymentLink.create({
        data: {
          organizationId,
          orderId,
          tokenHash: hashLinkToken(token),
          token: seal(token, keyRingOf(this.env), PURPOSE, organizationId),
          provider: activePaymentProvider,
          // O valor do link do Ton foi digitado no app dele: o saldo de agora fica registrado.
          amountMinor: externalUrl ? (amountMinor ?? balance) : amountMinor,
          externalUrl,
          createdById: userId,
        },
      });
      await this.audit.record(tx, {
        organizationId,
        actorUserId: userId,
        action: 'payment_link.created',
        entityType: 'payment_link',
        entityId: created.id,
        orderId,
        data: { provider: activePaymentProvider, amountMinor: amountMinor?.toString() ?? null },
      });
      return created;
    });
    return { link: await this.toDto(link), provider: link.provider as PaymentProvider };
  }

  async revoke(orderId: string): Promise<void> {
    const { organizationId, userId } = this.tenant.require();
    await this.prisma.$transaction(async (tx) => {
      const link = await tx.paymentLink.findFirst({ where: { orderId, revokedAt: null } });
      if (!link) throw new NotFoundException();
      await tx.paymentLink.update({ where: { id: link.id }, data: { revokedAt: new Date() } });
      await this.audit.record(tx, {
        organizationId,
        actorUserId: userId,
        action: 'payment_link.revoked',
        entityType: 'payment_link',
        entityId: link.id,
        orderId,
      });
    });
  }

  private async toDto(link: {
    token: string;
    organizationId: string;
    provider: string;
    amountMinor: bigint | null;
    createdAt: Date;
    createdById: string;
  }): Promise<PaymentLinkDto> {
    const person = await this.prisma.user.findUnique({
      where: { id: link.createdById },
      select: { name: true },
    });
    const token = open(link.token, keyRingOf(this.env), PURPOSE, link.organizationId);
    return {
      url: `${this.env.APP_URL}/p/${token}`,
      provider: link.provider as PaymentProvider,
      amountMinor: link.amountMinor?.toString() ?? null,
      createdAt: link.createdAt.toISOString(),
      createdByName: person?.name ?? null,
    };
  }
}
