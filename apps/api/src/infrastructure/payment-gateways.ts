import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ENV, type Env } from './env.js';

const TIMEOUT_MS = 10_000;

/** O provedor não respondeu como esperado: o cliente tenta de novo, nada foi gravado. */
const unavailable = (provider: string) =>
  new ServiceUnavailableException({
    code: 'PAYMENT_PROVIDER_UNAVAILABLE',
    message: `${provider} não respondeu. Tente de novo em instantes.`,
  });

async function call<T>(provider: string, url: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw unavailable(provider);
  }
  if (!response.ok) throw new PaymentGatewayError(provider, response.status);
  return (await response.json()) as T;
}

/** Resposta de erro do provedor, com o status, para quem chama decidir o que fazer. */
export class PaymentGatewayError extends Error {
  constructor(
    readonly provider: string,
    readonly status: number,
  ) {
    super(`${provider} respondeu ${status}`);
  }
}

export interface MercadoPagoTokens {
  accessToken: string;
  refreshToken: string | null;
  /** Segundos até o token de acesso vencer. */
  expiresIn: number;
  userId: string;
}

export interface MercadoPagoPayment {
  id: string;
  status: string;
  /** Valor em reais, como o Mercado Pago informa. */
  transactionAmount: number;
  refundedAmount: number;
  currency: string;
  externalReference: string | null;
  paymentTypeId: string | null;
  paymentMethodId: string | null;
  approvedAt: string | null;
}

/**
 * O Mercado Pago pela API pública: autorização da conta da loja (OAuth), preferência do Checkout
 * Pro e consulta do pagamento. A Ordely nunca vê dados de cartão.
 */
@Injectable()
export class MercadoPagoApi {
  constructor(@Inject(ENV) private readonly env: Env) {}

  get available(): boolean {
    return Boolean(this.env.MERCADOPAGO_CLIENT_ID);
  }

  authorizationUrl(state: string, redirectUri: string): string {
    const url = new URL('https://auth.mercadopago.com/authorization');
    url.searchParams.set('client_id', this.env.MERCADOPAGO_CLIENT_ID ?? '');
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('platform_id', 'mp');
    url.searchParams.set('state', state);
    url.searchParams.set('redirect_uri', redirectUri);
    return url.toString();
  }

  exchangeCode(code: string, redirectUri: string): Promise<MercadoPagoTokens> {
    return this.token({ grant_type: 'authorization_code', code, redirect_uri: redirectUri });
  }

  refresh(refreshToken: string): Promise<MercadoPagoTokens> {
    return this.token({ grant_type: 'refresh_token', refresh_token: refreshToken });
  }

  async createPreference(
    accessToken: string,
    input: {
      reference: string;
      title: string;
      amountMinor: bigint;
      currency: string;
      notificationUrl: string;
      backUrl: string;
    },
  ): Promise<{ url: string }> {
    const body = {
      items: [
        {
          id: input.reference,
          title: input.title,
          quantity: 1,
          unit_price: Number(input.amountMinor) / 100,
          currency_id: input.currency,
        },
      ],
      external_reference: input.reference,
      notification_url: input.notificationUrl,
      back_urls: { success: input.backUrl, pending: input.backUrl, failure: input.backUrl },
      auto_return: 'approved',
    };
    const result = await call<{ init_point: string }>(
      'O Mercado Pago',
      'https://api.mercadopago.com/checkout/preferences',
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${accessToken}`,
          'content-type': 'application/json',
          'x-idempotency-key': input.reference,
        },
        body: JSON.stringify(body),
      },
    );
    return { url: result.init_point };
  }

  async payment(accessToken: string, id: string): Promise<MercadoPagoPayment> {
    const raw = await call<{
      id: number | string;
      status: string;
      transaction_amount: number;
      transaction_amount_refunded?: number;
      currency_id: string;
      external_reference?: string | null;
      payment_type_id?: string | null;
      payment_method_id?: string | null;
      date_approved?: string | null;
    }>('O Mercado Pago', `https://api.mercadopago.com/v1/payments/${encodeURIComponent(id)}`, {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    return {
      id: String(raw.id),
      status: raw.status,
      transactionAmount: raw.transaction_amount,
      refundedAmount: raw.transaction_amount_refunded ?? 0,
      currency: raw.currency_id,
      externalReference: raw.external_reference ?? null,
      paymentTypeId: raw.payment_type_id ?? null,
      paymentMethodId: raw.payment_method_id ?? null,
      approvedAt: raw.date_approved ?? null,
    };
  }

  /** Devolve ao cliente, no próprio meio de pagamento. A mesma chave devolve uma vez só. */
  async refund(
    accessToken: string,
    paymentId: string,
    amountMinor: bigint,
    idempotencyKey: string,
  ): Promise<void> {
    await call<unknown>(
      'O Mercado Pago',
      `https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}/refunds`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${accessToken}`,
          'content-type': 'application/json',
          'x-idempotency-key': idempotencyKey,
        },
        body: JSON.stringify({ amount: Number(amountMinor) / 100 }),
      },
    );
  }

  private async token(grant: Record<string, string>): Promise<MercadoPagoTokens> {
    const raw = await call<{
      access_token: string;
      refresh_token?: string;
      expires_in: number;
      user_id: number | string;
    }>('O Mercado Pago', 'https://api.mercadopago.com/oauth/token', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        client_id: this.env.MERCADOPAGO_CLIENT_ID,
        client_secret: this.env.MERCADOPAGO_CLIENT_SECRET,
        ...grant,
      }),
    });
    return {
      accessToken: raw.access_token,
      refreshToken: raw.refresh_token ?? null,
      expiresIn: raw.expires_in,
      userId: String(raw.user_id),
    };
  }
}

export interface InfinitePayCheck {
  paid: boolean;
  /** Centavos cobrados (sem os juros do parcelamento, que o cliente paga à parte). */
  amountMinor: bigint;
  captureMethod: string | null;
}

/**
 * O checkout integrado da InfinitePay. Não pede chave: a conta é a InfiniteTag. O aviso não é
 * assinado, por isso todo aviso é conferido em `payment_check` antes de virar pagamento.
 */
@Injectable()
export class InfinitePayApi {
  async createLink(input: {
    handle: string;
    reference: string;
    description: string;
    amountMinor: bigint;
    webhookUrl: string;
    redirectUrl: string;
  }): Promise<{ url: string }> {
    return call<{ url: string }>('A InfinitePay', 'https://api.checkout.infinitepay.io/links', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        handle: input.handle,
        order_nsu: input.reference,
        items: [{ quantity: 1, price: Number(input.amountMinor), description: input.description }],
        webhook_url: input.webhookUrl,
        redirect_url: input.redirectUrl,
      }),
    });
  }

  async check(input: {
    handle: string;
    reference: string;
    transactionNsu: string;
    slug: string;
  }): Promise<InfinitePayCheck> {
    const raw = await call<{
      success?: boolean;
      paid?: boolean;
      amount?: number;
      capture_method?: string;
    }>('A InfinitePay', 'https://api.checkout.infinitepay.io/payment_check', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        handle: input.handle,
        order_nsu: input.reference,
        transaction_nsu: input.transactionNsu,
        slug: input.slug,
      }),
    });
    return {
      paid: raw.success === true && raw.paid === true,
      amountMinor: BigInt(Math.round(raw.amount ?? 0)),
      captureMethod: raw.capture_method ?? null,
    };
  }
}
