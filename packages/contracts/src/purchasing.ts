import { z } from 'zod';
import { optionalText, requiredName } from './fields.js';
import { currencySchema, moneySchema } from './money.js';

export const MAX_PURCHASE_QUANTITY = 99_999;

const quantity = z
  .number()
  .int('Use uma quantidade inteira.')
  .min(1, 'Informe uma quantidade maior que zero.')
  .max(MAX_PURCHASE_QUANTITY);
const unitCost = moneySchema.extend({
  amountMinor: z.string().regex(/^\d{1,12}$/, 'Informe um custo válido.'),
});
/** Texto decimal exato, nunca número: "5.4321". */
export const exchangeRateSchema = z
  .string()
  .regex(/^\d{1,10}(\.\d{1,10})?$/, 'Informe a taxa de câmbio.')
  .refine((value) => /[1-9]/.test(value), 'A taxa precisa ser maior que zero.');
const sumAmount = z.string().regex(/^\d{1,19}$/);

export const cycleStatusSchema = z.enum(['open', 'closed']);
export const acquisitionStateSchema = z.enum([
  'not_bought',
  'partially_bought',
  'bought',
  'unavailable',
]);
export type AcquisitionStateDto = z.infer<typeof acquisitionStateSchema>;

export const cycleInputSchema = z.object({
  name: requiredName(80),
  startsOn: z.iso.date('Informe uma data válida.'),
  /** A proposta é toda a demanda livre; aqui sai o que não entra. */
  excludeOrderIds: z.array(z.uuid()).max(1000).default([]),
  excludeProductIds: z.array(z.uuid()).max(1000).default([]),
});
export type CycleInput = z.input<typeof cycleInputSchema>;
export type CycleData = z.output<typeof cycleInputSchema>;

export const cycleOrdersSchema = z.object({ orderIds: z.array(z.uuid()).min(1).max(1000) });
export type CycleOrdersInput = z.infer<typeof cycleOrdersSchema>;

export const cycleProductUpdateSchema = z.object({
  /** `null` volta a usar o custo estimado do produto. */
  estimatedCost: unitCost.nullable().optional(),
  unavailable: z.boolean().optional(),
  notes: optionalText(300),
});
export type CycleProductUpdate = z.infer<typeof cycleProductUpdateSchema>;

export const purchaseInputSchema = z.object({
  productId: z.uuid(),
  quantity,
  unitCost,
  /** Obrigatória quando a moeda da compra não é a moeda base. */
  exchangeRate: exchangeRateSchema.optional(),
  purchasedAt: z.iso.datetime().optional(),
});
export type PurchaseInput = z.infer<typeof purchaseInputSchema>;

export const MAX_BATCH_PURCHASES = 100;

/** Várias compras de uma lista de uma vez: ou todas são gravadas, ou nenhuma. */
export const purchaseBatchSchema = z.object({
  purchases: z
    .array(purchaseInputSchema)
    .min(1, 'Informe pelo menos uma compra.')
    .max(MAX_BATCH_PURCHASES, `Registre até ${MAX_BATCH_PURCHASES} compras de uma vez.`),
});
export type PurchaseBatchInput = z.infer<typeof purchaseBatchSchema>;
export const createdPurchasesSchema = z.object({ ids: z.array(z.uuid()) });

export const purchaseUpdateSchema = z.object({
  quantity: quantity.optional(),
  unitCost: unitCost.optional(),
  exchangeRate: exchangeRateSchema.optional(),
});
export type PurchaseUpdate = z.infer<typeof purchaseUpdateSchema>;

export const moveAllocationSchema = z.object({
  fromItemId: z.uuid(),
  toItemId: z.uuid(),
  quantity,
});
export type MoveAllocationInput = z.infer<typeof moveAllocationSchema>;

export const releaseSchema = z.object({ quantity });
export type ReleaseInput = z.infer<typeof releaseSchema>;

export const writeOffSchema = z.object({ quantity, reason: requiredName(300) });
export type WriteOffInput = z.infer<typeof writeOffSchema>;

export const proposalSchema = z.object({
  orders: z.array(
    z.object({
      orderId: z.uuid(),
      orderNumber: z.number().int(),
      customerName: z.string(),
      items: z.array(
        z.object({
          itemId: z.uuid(),
          productId: z.uuid(),
          productName: z.string(),
          pending: z.number().int(),
        }),
      ),
    }),
  ),
});
export type ProposalDto = z.infer<typeof proposalSchema>;

export const cycleSummarySchema = z.object({
  id: z.uuid(),
  /** Número na loja, para o endereço da lista. */
  number: z.number().int(),
  name: z.string(),
  startsOn: z.iso.date(),
  status: cycleStatusSchema,
  products: z.number().int(),
  neededUnits: z.number().int(),
  missingUnits: z.number().int(),
  /** Na moeda base. */
  spentMinor: sumAmount,
  remainingEstimateMinor: sumAmount,
  productsWithoutEstimate: z.number().int(),
});
export const cycleListSchema = z.array(cycleSummarySchema);
export type CycleSummaryDto = z.infer<typeof cycleSummarySchema>;

export const demandSchema = z.object({
  itemId: z.uuid(),
  orderId: z.uuid(),
  orderNumber: z.number().int(),
  customerName: z.string(),
  confirmedAt: z.iso.datetime(),
  quantity: z.number().int(),
  pending: z.number().int(),
  allocated: z.number().int(),
  delivered: z.number().int(),
  /** Faz parte deste ciclo (e não só recebeu unidades dele). */
  inCycle: z.boolean(),
});
export type DemandDto = z.infer<typeof demandSchema>;

export const purchaseSchema = z.object({
  id: z.uuid(),
  quantity: z.number().int(),
  allocated: z.number().int(),
  writtenOff: z.number().int(),
  unitCost: moneySchema,
  exchangeRate: z.string(),
  purchasedAt: z.iso.datetime(),
  /** Custo total na moeda base. */
  costMinor: sumAmount,
});
export type PurchaseDto = z.infer<typeof purchaseSchema>;

export const cycleRowSchema = z.object({
  productId: z.uuid(),
  name: z.string(),
  sku: z.string(),
  categoryName: z.string().nullable(),
  photoVersion: z.string().nullable(),
  needed: z.number().int(),
  missing: z.number().int(),
  bought: z.number().int(),
  state: acquisitionStateSchema,
  unavailable: z.boolean(),
  notes: z.string().nullable(),
  estimatedUnitCost: moneySchema.nullable(),
  /** Verdadeiro quando o custo foi digitado nesta lista. */
  estimateFromList: z.boolean(),
  /** Quanto ainda deve ser gasto, na moeda base; `null` sem estimativa utilizável. */
  remainingEstimateMinor: sumAmount.nullable(),
  spentMinor: sumAmount,
  demands: z.array(demandSchema),
  purchases: z.array(purchaseSchema),
});
export type CycleRowDto = z.infer<typeof cycleRowSchema>;

export const cycleSchema = cycleSummarySchema.extend({
  rows: z.array(cycleRowSchema),
  /** Última taxa usada em cada moeda, como sugestão. */
  suggestedRates: z.partialRecord(currencySchema, z.string()),
  /** Taxa média das trocas de câmbio da lista; vale para as compras dela em dólar. */
  listRate: z.string().nullable(),
  /** Pedidos com demanda livre, fora de qualquer ciclo aberto. */
  ordersOutside: z.number().int(),
  /** Os pedidos que esta lista atende, com o que já foi comprado para cada um. */
  orders: z.array(
    z.object({
      orderId: z.uuid(),
      orderNumber: z.number().int(),
      customerName: z.string(),
      units: z.number().int(),
      allocated: z.number().int(),
      totalMinor: sumAmount,
      balanceMinor: sumAmount,
    }),
  ),
});
export type CycleDto = z.infer<typeof cycleSchema>;

export const leftoverSchema = z.object({
  productId: z.uuid(),
  name: z.string(),
  sku: z.string(),
  available: z.number().int(),
  /** Unidades esperadas por pedidos confirmados. */
  pending: z.number().int(),
  /** Quanto custou a sobra, na moeda base. */
  costMinor: sumAmount,
  lines: z.array(
    z.object({
      purchaseId: z.uuid(),
      available: z.number().int(),
      unitCost: moneySchema,
      purchasedAt: z.iso.datetime(),
      cycleName: z.string().nullable(),
      /** Compra avulsa pode ser corrigida aqui. */
      standalone: z.boolean(),
    }),
  ),
});
/** Unidades compradas que têm dono e ainda não saíram. */
export const toDeliverSchema = z.object({
  productId: z.uuid(),
  name: z.string(),
  sku: z.string(),
  quantity: z.number().int(),
  orders: z.array(
    z.object({
      orderId: z.uuid(),
      orderNumber: z.number().int(),
      customerName: z.string(),
      quantity: z.number().int(),
    }),
  ),
});
export type ToDeliverDto = z.infer<typeof toDeliverSchema>;

/** O estoque leve: as sobras (`items`) e o que espera entrega (PRODUCT §6.6). */
export const leftoverListSchema = z.object({
  items: z.array(leftoverSchema),
  toDeliver: z.array(toDeliverSchema),
  suggestedRates: z.partialRecord(currencySchema, z.string()),
});
export type LeftoverDto = z.infer<typeof leftoverSchema>;
export type LeftoverListDto = z.infer<typeof leftoverListSchema>;

export const createdSchema = z.object({ id: z.uuid() });
