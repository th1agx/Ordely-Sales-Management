import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../../infrastructure/env.js';
import { MercadoPagoApi, PaymentGatewayError } from '../../infrastructure/payment-gateways.js';
import { TENANT_PRISMA, type TenantPrisma } from '../../infrastructure/tenant-prisma.js';
import { mercadoPagoToken } from '../payment-links/connections.js';
import { conflict } from './errors.js';
import { providerOf } from './mappers.js';

/**
 * Devolve ao cliente, no provedor do link, o que ele pagou por lá. A Ordely só registra o estorno
 * depois que o provedor aceita; se o registro falhar, o aviso do provedor completa o que faltou
 * (a conta do estorno é a soma devolvida, então nada se repete).
 */
@Injectable()
export class ProviderRefunds {
  constructor(
    @Inject(TENANT_PRISMA) private readonly prisma: TenantPrisma,
    private readonly mercadoPago: MercadoPagoApi,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async refund(
    payment: {
      idempotencyKey: string;
      refundOfPaymentId: string | null;
      transactionId: string | null;
    },
    amountMinor: bigint,
    key: string,
  ): Promise<void> {
    if (providerOf(payment) !== 'mercadopago' || !payment.transactionId) {
      throw conflict('REFUND_NOT_VIA_PROVIDER');
    }
    try {
      const token = await mercadoPagoToken(this.prisma, this.mercadoPago, this.env);
      await this.mercadoPago.refund(token, payment.transactionId, amountMinor, key);
    } catch (error) {
      if (error instanceof PaymentGatewayError) throw conflict('PROVIDER_REFUND_FAILED');
      throw error;
    }
  }
}
