import {
  BILLING_PERIODS,
  FEATURES,
  PLAN_IDS,
  PLANS,
  type PlanCatalog,
  type PlanId,
  SUBSCRIPTION_STATUSES,
} from '@ordely/domain';
import { z } from 'zod';

export const planIdSchema = z.enum(PLAN_IDS);
export const subscriptionStatusSchema = z.enum(SUBSCRIPTION_STATUSES);
export const featureSchema = z.enum(FEATURES);
export const accessModeSchema = z.enum(['full', 'read_only']);
export const billingPeriodSchema = z.enum(BILLING_PERIODS);

/** O mínimo que a interface precisa em toda tela: o que o plano libera e se a loja só lê. */
export const subscriptionSummarySchema = z.object({
  plan: planIdSchema,
  status: subscriptionStatusSchema,
  mode: accessModeSchema,
  features: z.array(featureSchema),
});
export type SubscriptionSummaryDto = z.infer<typeof subscriptionSummarySchema>;

const when = z.iso.datetime().nullable();

const limit = z.number().int().min(1, 'Use 1 ou mais.').max(1_000_000).nullable();
const days = (min: number, max: number) =>
  z.number().int().min(min, `Use de ${min} a ${max}.`).max(max, `Use de ${min} a ${max}.`);

const planSettingsSchema = z.object({
  /** Em centavos de real, por mês. */
  priceMonthlyMinor: z.string().regex(/^[1-9]\d{0,8}$/, 'Informe o preço.'),
  /** `null` é sem limite. */
  people: limit,
  ordersPerMonth: limit,
  features: z
    .array(featureSchema)
    .max(FEATURES.length)
    .refine((list) => new Set(list).size === list.length, 'Recurso repetido.'),
});

/** Os planos e os prazos como vão pela rede e ficam guardados. Os nomes dos planos são fixos. */
export const planCatalogSchema = z.object({
  plans: z.object({
    essential: planSettingsSchema,
    professional: planSettingsSchema,
    team: planSettingsSchema,
  }),
  trialDays: days(1, 90),
  graceDays: days(0, 60),
  annualMonths: days(1, 12),
});
export type PlanCatalogDto = z.infer<typeof planCatalogSchema>;

export function catalogFromDto(dto: PlanCatalogDto): PlanCatalog {
  const plan = (id: PlanId) => ({
    ...dto.plans[id],
    id,
    name: PLANS[id].name,
    priceMonthlyMinor: BigInt(dto.plans[id].priceMonthlyMinor),
  });
  return {
    trialDays: dto.trialDays,
    graceDays: dto.graceDays,
    annualMonths: dto.annualMonths,
    plans: {
      essential: plan('essential'),
      professional: plan('professional'),
      team: plan('team'),
    },
  };
}

export function catalogToDto(catalog: PlanCatalog): PlanCatalogDto {
  const plan = (id: PlanId) => {
    const spec = catalog.plans[id];
    return {
      priceMonthlyMinor: String(spec.priceMonthlyMinor),
      people: spec.people,
      ordersPerMonth: spec.ordersPerMonth,
      features: [...spec.features],
    };
  };
  return {
    trialDays: catalog.trialDays,
    graceDays: catalog.graceDays,
    annualMonths: catalog.annualMonths,
    plans: {
      essential: plan('essential'),
      professional: plan('professional'),
      team: plan('team'),
    },
  };
}

/** A assinatura da loja, com os limites e o quanto já foi usado. */
export const subscriptionSchema = subscriptionSummarySchema.extend({
  planName: z.string(),
  /** Em centavos de real, por mês. Nulo no piloto: não se paga. */
  priceMonthlyMinor: z.string().nullable(),
  trialEndsAt: when,
  periodEndsAt: when,
  pastDueSince: when,
  /** Quando a loja passa a somente leitura, se isso ainda vai acontecer. */
  readOnlyFrom: when,
  /** `null` é sem limite. */
  limits: z.object({
    people: z.number().int().nullable(),
    ordersPerMonth: z.number().int().nullable(),
  }),
  usage: z.object({
    people: z.number().int(),
    pendingInvitations: z.number().int(),
    ordersThisMonth: z.number().int(),
  }),
  ordersLimit: z.object({
    level: z.enum(['ok', 'warning', 'over', 'blocked']),
    percent: z.number().int().nullable(),
    blockedFrom: when,
  }),
  /** Falso até existir um provedor de cobrança: não há como assinar nem trocar de plano. */
  billingActive: z.boolean(),
  /** Os planos à venda hoje. */
  catalog: planCatalogSchema,
});
export type SubscriptionDto = z.infer<typeof subscriptionSchema>;

/** Uma loja na administração da plataforma: só a assinatura, nunca os dados comerciais. */
export const adminSubscriptionSchema = z.object({
  organizationId: z.uuid(),
  name: z.string(),
  ownerName: z.string().nullable(),
  ownerEmail: z.string().nullable(),
  plan: planIdSchema,
  status: subscriptionStatusSchema,
  mode: accessModeSchema,
  trialEndsAt: when,
  periodEndsAt: when,
  pastDueSince: when,
  people: z.number().int(),
  createdAt: z.iso.datetime(),
});
export type AdminSubscriptionDto = z.infer<typeof adminSubscriptionSchema>;
export const adminSubscriptionListSchema = z.array(adminSubscriptionSchema);

export const adminSubscriptionUpdateSchema = z
  .object({
    plan: planIdSchema.optional(),
    status: subscriptionStatusSchema.optional(),
    trialEndsAt: z.iso.datetime().nullable().optional(),
    periodEndsAt: z.iso.datetime().nullable().optional(),
    pastDueSince: z.iso.datetime().nullable().optional(),
  })
  .refine((input) => Object.keys(input).length > 0, 'Informe o que mudar.');
export type AdminSubscriptionUpdate = z.infer<typeof adminSubscriptionUpdateSchema>;

/**
 * Assinar ou trocar de plano. A resposta leva à página de pagamento do provedor de cobrança
 * (Mercado Pago), onde o cartão é digitado; a Ordely nunca o recebe (PRODUCT §6.12).
 */
export const checkoutInputSchema = z.object({ plan: planIdSchema, period: billingPeriodSchema });
export type CheckoutInput = z.infer<typeof checkoutInputSchema>;
export const checkoutResultSchema = z.object({ url: z.url() });

export const CANCEL_REASONS = ['price', 'missing', 'stopped', 'other'] as const;
/** O motivo é opcional e só serve para a Ordely entender quem sai. */
export const cancelInputSchema = z.object({ reason: z.enum(CANCEL_REASONS).nullable() });
export type CancelInput = z.infer<typeof cancelInputSchema>;
