import { PAYMENT_PROVIDERS } from '@ordely/domain';
import { z } from 'zod';
import { fulfillmentStatusSchema, paymentMethodSchema } from './orders.js';

export const paymentProviderSchema = z.enum(PAYMENT_PROVIDERS);

/** As contas de recebimento da loja. Nenhum segredo sai do servidor. */
export const paymentProvidersSchema = z.object({
  /** O provedor que os links novos usam; `null` sem conta conectada. */
  active: paymentProviderSchema.nullable(),
  mercadopago: z.object({
    /** A Ordely tem o aplicativo do Mercado Pago configurado (variáveis do servidor). */
    available: z.boolean(),
    connected: z.boolean(),
    /** O identificador da conta conectada, para o dono reconhecê-la. */
    account: z.string().nullable(),
  }),
  infinitepay: z.object({
    connected: z.boolean(),
    handle: z.string().nullable(),
  }),
  ton: z.object({ connected: z.boolean() }),
});
export type PaymentProvidersDto = z.infer<typeof paymentProvidersSchema>;

export const infinitePayInputSchema = z.object({
  handle: z.string().trim().min(1, 'Informe a InfiniteTag.').max(41),
});
export type InfinitePayInput = z.infer<typeof infinitePayInputSchema>;

export const activeProviderInputSchema = z.object({ provider: paymentProviderSchema });
export type ActiveProviderInput = z.infer<typeof activeProviderInputSchema>;

/** Para onde o navegador vai para autorizar a conta no Mercado Pago. */
export const providerAuthorizationSchema = z.object({ url: z.url() });

const minor = z.string().regex(/^\d{1,12}$/, 'Informe um valor inteiro, em centavos.');

/** Sem valor, o link cobra o saldo do pedido; com valor, um sinal fixo (nunca acima do saldo). */
export const paymentLinkInputSchema = z.object({
  amountMinor: minor.nullable().optional(),
  /** Só no Ton: o link criado no app dele, com esse valor. */
  externalUrl: z.string().trim().max(500).optional(),
});
export type PaymentLinkInput = z.infer<typeof paymentLinkInputSchema>;

export const paymentLinkSchema = z.object({
  /** O endereço público, para mandar ao cliente. */
  url: z.url(),
  provider: paymentProviderSchema,
  amountMinor: z.string().nullable(),
  createdAt: z.iso.datetime(),
  createdByName: z.string().nullable(),
});
export type PaymentLinkDto = z.infer<typeof paymentLinkSchema>;
export const orderPaymentLinkSchema = z.object({
  link: paymentLinkSchema.nullable(),
  /** O provedor que um link novo usaria; `null` sem conta conectada. */
  provider: paymentProviderSchema.nullable(),
});

export const linkRefusalSchema = z.enum([
  'revoked',
  'draft',
  'cancelled',
  'paid',
  'below_minimum',
  'outdated',
]);

/** O que o cliente vê no link: o pedido, sem custo, lucro nem dados de outros pedidos. */
export const publicPaymentPageSchema = z.object({
  store: z.object({
    name: z.string(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
    address: z.string().nullable(),
    logoUrl: z.string().nullable(),
  }),
  order: z.object({
    number: z.number().int(),
    customerFirstName: z.string(),
    currency: z.string(),
    /** Quando a loja confirmou o pedido. */
    confirmedAt: z.iso.datetime().nullable(),
    /** Previsão de entrega (AAAA-MM-DD). */
    expectedDate: z.iso.date().nullable(),
    fulfillmentStatus: fulfillmentStatusSchema,
    items: z.array(
      z.object({
        name: z.string(),
        quantity: z.number().int(),
        unitPriceMinor: z.string(),
        totalMinor: z.string(),
        /** A foto do produto, pelo próprio link. */
        photoUrl: z.string().nullable(),
      }),
    ),
    /** O que já entrou no pedido; estorno vem negativo. Sem observações nem quem registrou. */
    payments: z.array(
      z.object({
        paidAt: z.iso.datetime(),
        method: paymentMethodSchema,
        amountMinor: z.string(),
        transactionId: z.string().nullable(),
      }),
    ),
    subtotalMinor: z.string(),
    discountMinor: z.string(),
    feeMinor: z.string(),
    totalMinor: z.string(),
    paidMinor: z.string(),
    balanceMinor: z.string(),
  }),
  /** Reais por dólar de agora, para a referência em dólar; `null` sem taxa. */
  usdRate: z.string().nullable(),
  /** Quanto o botão cobra agora. */
  amountMinor: z.string(),
  provider: paymentProviderSchema,
  refusal: linkRefusalSchema.nullable(),
});
export type PublicPaymentPageDto = z.infer<typeof publicPaymentPageSchema>;

/** A página do provedor para onde o cliente segue. */
export const checkoutSchema = z.object({ url: z.url() });
export type CheckoutDto = z.infer<typeof checkoutSchema>;
