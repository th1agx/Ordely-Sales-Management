/** O console da plataforma. Por loja saem só contagens de uso, nunca os dados comerciais dela. */
import { z } from 'zod';
import { planCatalogSchema } from './subscription.js';
import { accessModeSchema, planIdSchema, subscriptionStatusSchema } from './subscription.js';

const when = z.iso.datetime().nullable();
const int = z.number().int();
const day = z.iso.date();
/** Centavos de real, como texto. */
const money = z.string().regex(/^-?\d+$/);

export const ADMIN_PERIODS = [7, 30, 90] as const;
export const adminPeriodSchema = z.object({
  days: z.coerce
    .number()
    .pipe(z.literal([...ADMIN_PERIODS]))
    .default(30),
});

const compared = z.object({ current: z.number(), previous: z.number() });

export const adminOverviewSchema = z.object({
  /** Primeiro dia com registro de uso; nulo enquanto não houver nenhum. */
  trackingSince: day.nullable(),
  totals: z.object({ stores: int, users: int }),
  activeStores: compared,
  activePeople: compared,
  newUsers: compared,
  orders: compared,
  /** Parte das requisições que terminou em erro do servidor, de 0 a 1. */
  errorRate: z.object({ current: z.number().nullable(), previous: z.number().nullable() }),
  /** Soma de todas as lojas; nula com menos de três vendendo no período. */
  soldMinor: z.object({ current: money.nullable(), previous: money.nullable() }),
  series: z.array(
    z.object({
      day,
      signups: int,
      activePeople: int,
      orders: int,
      requests: int,
      errors: int,
    }),
  ),
  activation: z.object({
    stores: int,
    withProduct: int,
    withOrder: int,
    withPurchaseList: int,
    withTeam: int,
  }),
});
export type AdminOverviewDto = z.infer<typeof adminOverviewSchema>;

export const adminStoreSchema = z.object({
  organizationId: z.uuid(),
  name: z.string(),
  ownerName: z.string().nullable(),
  ownerEmail: z.string().nullable(),
  /** O telefone que a própria loja cadastrou nos dados dela. */
  phone: z.string().nullable(),
  plan: planIdSchema,
  status: subscriptionStatusSchema,
  mode: accessModeSchema,
  trialEndsAt: when,
  periodEndsAt: when,
  pastDueSince: when,
  createdAt: z.iso.datetime(),
  people: int,
  products: int,
  purchaseLists: int,
  ordersTotal: int,
  /** Pedidos criados nos últimos 30 dias e nos 30 anteriores. */
  orders30: int,
  ordersPrevious30: int,
  /** Pedidos por semana, das 12 últimas, a mais recente no fim. */
  weekly: z.array(int).length(12),
  lastOrderAt: when,
  lastSeenAt: when,
});
export type AdminStoreDto = z.infer<typeof adminStoreSchema>;
export const adminStoreListSchema = z.array(adminStoreSchema);

export const adminStoreDetailSchema = z.object({
  members: z.array(
    z.object({ name: z.string(), email: z.string(), role: z.string(), lastSeenAt: when }),
  ),
  history: z.array(
    z.object({
      fromPlan: z.string().nullable(),
      fromStatus: z.string().nullable(),
      toPlan: z.string(),
      toStatus: z.string(),
      occurredAt: z.iso.datetime(),
    }),
  ),
});
export type AdminStoreDetailDto = z.infer<typeof adminStoreDetailSchema>;

export const adminUserSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  twoFactor: z.boolean(),
  google: z.boolean(),
  createdAt: z.iso.datetime(),
  lastSeenAt: when,
  stores: z.array(z.object({ name: z.string(), role: z.string() })),
});
export type AdminUserDto = z.infer<typeof adminUserSchema>;
export const adminUserListSchema = z.array(adminUserSchema);

export const adminTechnicalSchema = z.object({
  requests: compared,
  /** Aproximados pelas faixas de duração: 0,1 s, 0,3 s, 1 s, 3 s ou acima. */
  p50Ms: int.nullable(),
  p95Ms: int.nullable(),
  series: z.array(z.object({ day, requests: int, errors: int })),
  routes: z.array(
    z.object({
      method: z.string(),
      route: z.string(),
      requests: int,
      errors4xx: int,
      errors5xx: int,
      averageMs: int,
      p95Ms: int,
    }),
  ),
  databaseBytes: int,
});
export type AdminTechnicalDto = z.infer<typeof adminTechnicalSchema>;

export const adminAuditSchema = z.array(
  z.object({
    id: z.uuid(),
    occurredAt: z.iso.datetime(),
    actorEmail: z.string().nullable(),
    action: z.string(),
    storeName: z.string().nullable(),
    detail: z.string().nullable(),
  }),
);
export type AdminAuditDto = z.infer<typeof adminAuditSchema>;

export const CONTACT_CHANNELS = ['email', 'whatsapp'] as const;
export const CONTACT_REASONS = ['trial', 'past_due', 'canceled', 'idle'] as const;
export const adminPlansSchema = z.object({
  catalog: planCatalogSchema,
  /** Quantas lojas estão em cada plano, fora as gratuitas, que não têm limite. */
  stores: z.object({
    essential: z.number().int(),
    professional: z.number().int(),
    team: z.number().int(),
  }),
  history: z.array(
    z.object({
      id: z.string(),
      occurredAt: z.iso.datetime(),
      actorEmail: z.string().nullable(),
      changes: z.array(z.string()),
    }),
  ),
});
export type AdminPlansDto = z.infer<typeof adminPlansSchema>;

export const adminContactSchema = z.object({
  channel: z.enum(CONTACT_CHANNELS),
  reason: z.enum(CONTACT_REASONS),
});
export type AdminContactInput = z.infer<typeof adminContactSchema>;

export const ENTRY_KINDS = ['income', 'cost'] as const;
export const adminEntryInputSchema = z.object({
  kind: z.enum(ENTRY_KINDS),
  description: z.string().trim().min(1, 'Descreva o lançamento.').max(120),
  amountMinor: z.string().regex(/^[1-9]\d{0,11}$/, 'Informe o valor.'),
  occurredOn: day,
});
export type AdminEntryInput = z.infer<typeof adminEntryInputSchema>;

export const adminFinanceSchema = z.object({
  /** Os últimos 12 meses, o atual no fim, no formato AAAA-MM. */
  months: z.array(z.object({ month: z.string(), incomeMinor: money, costMinor: money })),
  entries: z.array(
    z.object({
      id: z.uuid(),
      kind: z.enum(ENTRY_KINDS),
      description: z.string(),
      amountMinor: money,
      occurredOn: day,
    }),
  ),
});
export type AdminFinanceDto = z.infer<typeof adminFinanceSchema>;
