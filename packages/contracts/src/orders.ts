import { PAYMENT_PROVIDERS } from '@ordely/domain';
import { z } from 'zod';
import { optionalText } from './fields.js';

export const MAX_ORDER_ITEMS = 100;
export const MAX_ITEM_QUANTITY = 9_999;
/** Quantos pedidos um recebimento atinge. */
export const MAX_RECEIPT_ORDERS = 100;

/** Até 12 dígitos: o total de um pedido cabe com folga num `bigint` do banco. */
const amount = z.string().regex(/^\d{1,12}$/, 'Informe um valor válido.');
const positiveAmount = amount.refine((value) => value !== '0' && !/^0+$/.test(value), {
  message: 'Informe um valor maior que zero.',
});
/** Somas de vários itens ou pedidos. */
const sumAmount = z.string().regex(/^\d{1,19}$/);

export const orderLifecycleSchema = z.enum(['draft', 'confirmed', 'cancelled']);
export const fulfillmentStatusSchema = z.enum([
  'draft',
  'awaiting_purchase',
  'partially_fulfilled',
  'ready_for_delivery',
  'delivered',
  'cancelled',
]);
export const financialStatusSchema = z.enum(['pending', 'partially_paid', 'paid', 'refunded']);
export const paymentMethodSchema = z.enum(['pix', 'cash', 'card', 'transfer', 'other']);
export type PaymentMethodDto = z.infer<typeof paymentMethodSchema>;

export const discountSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('amount'), amountMinor: amount }),
  /** Em pontos-base: 10,5% é 1050. */
  z.object({ type: z.literal('percent'), basisPoints: z.number().int().min(0).max(10_000) }),
]);
export type DiscountInput = z.infer<typeof discountSchema>;

export const orderItemInputSchema = z.object({
  /** Presente ao editar um item que já existe. */
  id: z.uuid().optional(),
  productId: z.uuid(),
  quantity: z
    .number()
    .int('Use uma quantidade inteira.')
    .min(1, 'Informe uma quantidade maior que zero.')
    .max(MAX_ITEM_QUANTITY),
  unitPriceMinor: amount,
  /** Taxa por unidade deste produto; com ela, a taxa do pedido é a soma das taxas dos itens. */
  unitFeeMinor: amount.optional(),
});
export type OrderItemInput = z.infer<typeof orderItemInputSchema>;

const items = z
  .array(orderItemInputSchema)
  .min(1, 'Adicione pelo menos um produto.')
  .max(MAX_ORDER_ITEMS);
const expectedDate = z.iso.date('Informe uma data válida.').nullable();

export const paymentInputSchema = z.object({
  amountMinor: positiveAmount,
  method: paymentMethodSchema,
  /** Sem data, vale o momento do registro. */
  paidAt: z.iso.datetime().optional(),
  notes: optionalText(300),
  /** Código da transação (Pix, cartão ou banco), para rastrear o pagamento. */
  transactionId: optionalText(100),
});
export type PaymentInput = z.infer<typeof paymentInputSchema>;

/**
 * Um valor recebido de um cliente que paga vários pedidos de uma vez. Sem `shares`, a Ordely
 * distribui do pedido mais antigo ao mais novo; com `shares`, vale o ajuste de quem registra,
 * e a soma tem de ser o valor recebido.
 */
export const receiptInputSchema = z.object({
  amountMinor: positiveAmount,
  method: paymentMethodSchema,
  paidAt: z.iso.datetime().optional(),
  notes: optionalText(300),
  shares: z
    .array(z.object({ orderId: z.uuid(), amountMinor: positiveAmount }))
    .min(1)
    .max(MAX_RECEIPT_ORDERS)
    .optional(),
});
export type ReceiptInput = z.infer<typeof receiptInputSchema>;

export const receiptSchema = z.object({
  amountMinor: sumAmount,
  /** Um pagamento por pedido, do mais antigo ao mais novo. */
  payments: z.array(
    z.object({ orderId: z.uuid(), orderNumber: z.number().int(), amountMinor: sumAmount }),
  ),
});
export type ReceiptDto = z.infer<typeof receiptSchema>;

export const orderInputSchema = z.object({
  customerId: z.uuid('Escolha o cliente.'),
  items,
  discount: discountSchema.nullable().optional(),
  /** Taxa somada ao total, no mesmo formato do desconto. */
  fee: discountSchema.nullable().optional(),
  expectedDate: expectedDate.optional(),
  notes: optionalText(1000),
  draft: z.boolean().default(false),
  /** Adiantamento recebido junto com o pedido. */
  advance: paymentInputSchema.optional(),
});
export type OrderInput = z.input<typeof orderInputSchema>;
export type OrderData = z.output<typeof orderInputSchema>;

export const orderUpdateSchema = z.object({
  customerId: z.uuid().optional(),
  items: items.optional(),
  /** Ausente mantém o valor guardado; `null` tira o desconto. */
  discount: discountSchema.nullable().optional(),
  /** Taxa somada ao total, no mesmo formato do desconto. */
  fee: discountSchema.nullable().optional(),
  expectedDate: expectedDate.optional(),
  notes: optionalText(1000),
});
export type OrderUpdate = z.infer<typeof orderUpdateSchema>;

export const cancelOrderSchema = z
  .object({
    /** Obrigatório quando há valor pago. */
    paid: z.enum(['refund', 'keep']).optional(),
    /** Devolver o que foi pago pelo link ao cliente, no próprio provedor, antes de registrar. */
    viaProvider: z.boolean().optional(),
    /**
     * O que fazer com as unidades já compradas para o pedido: voltam ao estoque como sobra
     * (o padrão) ou saem dele com uma baixa.
     */
    stock: z.enum(['return', 'writeoff']).optional(),
    /** O cliente devolveu o que já recebeu: as entregas são desfeitas antes de cancelar. */
    returned: z.boolean().optional(),
    reason: optionalText(300),
  })
  .refine((input) => input.paid !== 'keep' || Boolean(input.reason), {
    path: ['reason'],
    message: 'Diga por que o valor fica retido.',
  })
  .refine((input) => input.stock !== 'writeoff' || Boolean(input.reason), {
    path: ['reason'],
    message: 'Diga por que as unidades não voltam ao estoque.',
  });
export type CancelOrderInput = z.infer<typeof cancelOrderSchema>;

/** Devolução de parte do que o cliente recebeu: os itens saem do pedido e o valor pode voltar. */
export const returnOrderSchema = z
  .object({
    items: z
      .array(z.object({ itemId: z.uuid(), quantity: z.number().int().min(1).max(100000) }))
      .min(1)
      .max(100),
    /** Quanto devolver em dinheiro (0 mantém o valor pago, só se o total novo ainda o cobre). */
    refundMinor: z.string().regex(/^\d{1,15}$/, 'Valor inválido.'),
    viaProvider: z.boolean().optional(),
    stock: z.enum(['return', 'writeoff']).optional(),
    reason: optionalText(300),
  })
  .refine((input) => input.stock !== 'writeoff' || Boolean(input.reason), {
    path: ['reason'],
    message: 'Diga por que as unidades não voltam ao estoque.',
  });
export type ReturnOrderInput = z.infer<typeof returnOrderSchema>;

export const refundInputSchema = z.object({
  amountMinor: positiveAmount,
  notes: optionalText(300),
  /** Devolve o dinheiro ao cliente no provedor do link (Mercado Pago) e registra o estorno. */
  viaProvider: z.boolean().optional(),
});
export type RefundInput = z.infer<typeof refundInputSchema>;

export const orderItemSchema = z.object({
  id: z.uuid(),
  productId: z.uuid(),
  productName: z.string(),
  sku: z.string(),
  quantity: z.number().int(),
  allocatedQuantity: z.number().int(),
  deliveredQuantity: z.number().int(),
  unitPriceMinor: z.string(),
  unitFeeMinor: z.string(),
  subtotalMinor: sumAmount,
  /** Sobra do produto que pode ser usada neste pedido. */
  leftoverAvailable: z.number().int(),
  /** A última lista de compras em que o item entrou. */
  cycle: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  photoVersion: z.string().nullable(),
});

export const deliveryInputSchema = z.object({
  /** Sem itens, entrega tudo o que já foi comprado e ainda não saiu. */
  items: z
    .array(z.object({ itemId: z.uuid(), quantity: z.number().int().min(1).max(MAX_ITEM_QUANTITY) }))
    .min(1, 'Escolha o que será entregue.')
    .max(MAX_ORDER_ITEMS)
    .optional(),
});
export type DeliveryInput = z.infer<typeof deliveryInputSchema>;

export const deliverySchema = z.object({
  id: z.uuid(),
  deliveredAt: z.iso.datetime(),
  deliveredByName: z.string().nullable(),
  revertedAt: z.iso.datetime().nullable(),
  items: z.array(
    z.object({ itemId: z.uuid(), productName: z.string(), quantity: z.number().int() }),
  ),
});
export type DeliveryDto = z.infer<typeof deliverySchema>;
export type OrderItemDto = z.infer<typeof orderItemSchema>;

export const paymentSchema = z.object({
  id: z.uuid(),
  /** Negativo é estorno. */
  amountMinor: z.string(),
  method: paymentMethodSchema,
  paidAt: z.iso.datetime(),
  notes: z.string().nullable(),
  transactionId: z.string().nullable(),
  refundOfPaymentId: z.uuid().nullable(),
  /** Quanto ainda pode ser estornado deste pagamento. */
  refundableMinor: z.string(),
  /** Onde o dinheiro volta ao cliente pela Ordely; nulo quando o estorno só se registra. */
  refundVia: z.enum(['mercadopago']).nullable(),
  deletableUntil: z.iso.datetime().nullable(),
});
export type PaymentDto = z.infer<typeof paymentSchema>;

/**
 * Dinheiro pago pelo link que não coube no pedido (cancelado ou já quitado por outro meio): não
 * entra no pedido, e a loja precisa devolver ao cliente ou acertar. Some quando alguém marca
 * como resolvido.
 */
export const unappliedPaymentSchema = z.object({
  provider: z.enum(PAYMENT_PROVIDERS),
  providerPaymentId: z.string(),
  amountMinor: sumAmount,
  occurredAt: z.iso.datetime(),
});
export type UnappliedPaymentDto = z.infer<typeof unappliedPaymentSchema>;

export const resolveUnappliedInputSchema = z.object({
  provider: z.enum(PAYMENT_PROVIDERS),
  providerPaymentId: z.string().min(1).max(200),
});
export type ResolveUnappliedInput = z.infer<typeof resolveUnappliedInputSchema>;

const orderBase = {
  id: z.uuid(),
  number: z.number().int(),
  customer: z.object({
    id: z.uuid(),
    name: z.string(),
    phone: z.string().nullable(),
    whatsapp: z.string().nullable(),
  }),
  lifecycle: orderLifecycleSchema,
  fulfillmentStatus: fulfillmentStatusSchema,
  financialStatus: financialStatusSchema,
  currency: z.string(),
  totalMinor: sumAmount,
  paidMinor: sumAmount,
  expectedDate: z.iso.date().nullable(),
  createdAt: z.iso.datetime(),
};

export const orderSummarySchema = z.object({
  ...orderBase,
  itemCount: z.number().int(),
  /** Unidades pedidas, compradas e entregues, somando os itens. */
  units: z.number().int(),
  allocatedUnits: z.number().int(),
  deliveredUnits: z.number().int(),
  /** Os três primeiros itens, para a lista mostrar o que foi pedido. */
  preview: z.array(
    z.object({
      productId: z.uuid(),
      name: z.string(),
      quantity: z.number().int(),
      photoVersion: z.string().nullable(),
    }),
  ),
});
export type OrderSummaryDto = z.infer<typeof orderSummarySchema>;

/** O que o site do vendedor mandou junto com o pedido, para ele conferir antes de confirmar. */
export const externalInfoSchema = z.object({
  source: z.string(),
  /** O identificador do pedido no site. */
  reference: z.string(),
  receivedAt: z.iso.datetime(),
  /** Itens cujo SKU a Ordely não reconheceu: ficam fora do pedido e aqui, para o vendedor decidir. */
  unmatched: z.array(
    z.object({
      sku: z.string(),
      name: z.string().nullable(),
      quantity: z.number().int(),
      unitPriceMinor: z.string(),
      reason: z.enum(['unknown', 'inactive']),
    }),
  ),
  /** O pagamento que o site diz ter recebido: um rascunho não recebe pagamento. */
  paid: z
    .object({
      amountMinor: z.string(),
      method: paymentMethodSchema,
      paidAt: z.iso.datetime().nullable(),
    })
    .nullable(),
  /** Verdadeiro quando o desconto do site passava do total dos itens reconhecidos. */
  discountIgnored: z.boolean(),
});
export type ExternalInfoDto = z.infer<typeof externalInfoSchema>;

export const orderSchema = z.object({
  ...orderBase,
  external: externalInfoSchema.nullable(),
  subtotalMinor: sumAmount,
  discountMinor: sumAmount,
  feeMinor: sumAmount,
  notes: z.string().nullable(),
  cancellationReason: z.string().nullable(),
  /** Enviada de volta em `If-Match` para editar o pedido. */
  version: z.string(),
  items: z.array(orderItemSchema),
  payments: z.array(paymentSchema),
  deliveries: z.array(deliverySchema),
  unappliedPayments: z.array(unappliedPaymentSchema),
});
export type OrderDto = z.infer<typeof orderSchema>;

export const orderFilterSchema = z.enum([
  'all',
  'draft',
  'awaiting',
  'ready',
  'with_balance',
  /** Entregue, com saldo. */
  'to_receive',
  /** Entregue e pago. */
  'done',
  'cancelled',
]);
export type OrderFilter = z.infer<typeof orderFilterSchema>;

export const orderQuerySchema = z.object({
  filter: orderFilterSchema.default('all'),
  /** Nome do cliente ou número do pedido. */
  search: z.string().trim().max(120).optional(),
  customerId: z.uuid().optional(),
  /** Número do último pedido já recebido. */
  cursor: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export type OrderQuery = z.infer<typeof orderQuerySchema>;

export const orderPageSchema = z.object({
  items: z.array(orderSummarySchema),
  nextCursor: z.number().int().nullable(),
});

export const orderTotalsQuerySchema = z.object({ customerId: z.uuid().optional() });
export type OrderTotalsQuery = z.infer<typeof orderTotalsQuerySchema>;

export const orderOverviewSchema = z.object({
  counts: z.record(orderFilterSchema, z.number().int()),
  /** Total e saldo dos pedidos de cada filtro; nulo para quem não vê o financeiro. */
  amounts: z
    .record(orderFilterSchema, z.object({ totalMinor: sumAmount, balanceMinor: sumAmount }))
    .nullable(),
  /** Pedidos confirmados: quanto foi comprado e quanto falta receber. */
  /** Nulos para quem não vê o financeiro, quando não é o saldo de um cliente. */
  purchasedMinor: sumAmount.nullable(),
  receivableMinor: sumAmount.nullable(),
});
export type OrderOverviewDto = z.infer<typeof orderOverviewSchema>;

export const orderEventSchema = z.object({
  id: z.uuid(),
  action: z.string(),
  actorName: z.string().nullable(),
  occurredAt: z.iso.datetime(),
  data: z.record(z.string(), z.unknown()).nullable(),
});
export const orderHistorySchema = z.array(orderEventSchema);
export type OrderEventDto = z.infer<typeof orderEventSchema>;
