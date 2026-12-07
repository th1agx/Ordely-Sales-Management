import { QUOTE_KINDS, RATE_SOURCES, isMarkupPercent } from '@ordely/domain';
import { z } from 'zod';
import { requiredName } from './fields.js';
import { currencySchema, moneySchema } from './money.js';
import { exchangeRateSchema } from './purchasing.js';

const amount = z.string().regex(/^\d{1,19}$/);
/** Lucro pode ser negativo. */
const signed = z.string().regex(/^-?\d{1,19}$/);

export const expenseInputSchema = z.object({
  /** Sem lista, é uma despesa geral. */
  cycleId: z.uuid().nullable().default(null),
  description: requiredName(120),
  amount: moneySchema.extend({
    amountMinor: z
      .string()
      .regex(/^\d{1,12}$/, 'Informe um valor válido.')
      .refine((value) => /[1-9]/.test(value), 'Informe um valor maior que zero.'),
  }),
  exchangeRate: exchangeRateSchema.optional(),
  incurredOn: z.iso.date('Informe uma data válida.'),
});
export type ExpenseInput = z.input<typeof expenseInputSchema>;
export type ExpenseData = z.output<typeof expenseInputSchema>;

export const expenseSchema = z.object({
  id: z.uuid(),
  cycleId: z.uuid().nullable(),
  description: z.string(),
  amount: moneySchema,
  exchangeRate: z.string(),
  /** Na moeda base. */
  baseMinor: amount,
  incurredOn: z.iso.date(),
});
export type ExpenseDto = z.infer<typeof expenseSchema>;

const exchangedAmount = z
  .string()
  .regex(/^\d{1,12}$/, 'Informe um valor válido.')
  .refine((value) => /[1-9]/.test(value), 'Informe um valor maior que zero.');

/** Troca da moeda base por dólar: não é despesa, só define a taxa da lista. */
export const exchangeInputSchema = z.object({
  /** Quanto saiu, na moeda base. */
  paidMinor: exchangedAmount,
  /** Quantos dólares entraram, em centavos. */
  usdMinor: exchangedAmount,
  exchangedOn: z.iso.date('Informe uma data válida.'),
});
export type ExchangeInput = z.infer<typeof exchangeInputSchema>;

export const exchangeSchema = exchangeInputSchema.extend({ id: z.uuid() });
export type ExchangeDto = z.infer<typeof exchangeSchema>;

export const expenseQuerySchema = z.object({
  /** Mês no formato 2026-12; vale para as despesas gerais. */
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
});
export type ExpenseQuery = z.infer<typeof expenseQuerySchema>;

export const expenseListSchema = z.object({
  items: z.array(expenseSchema),
  totalMinor: amount,
  suggestedRates: z.partialRecord(currencySchema, z.string()),
});
export type ExpenseListDto = z.infer<typeof expenseListSchema>;

export const orderResultSchema = z.object({
  totalMinor: amount,
  /** Nulo em rascunho e cancelado, que não entram em resultado. */
  applies: z.boolean(),
  estimatedCostMinor: amount.nullable(),
  realizedCostMinor: amount.nullable(),
  expensesMinor: amount,
  estimatedProfitMinor: signed.nullable(),
  realizedProfitMinor: signed.nullable(),
  items: z.array(
    z.object({
      itemId: z.uuid(),
      productName: z.string(),
      estimatedCostMinor: amount.nullable(),
      realizedCostMinor: amount.nullable(),
      /** As compras que atenderam o item. */
      sources: z.array(
        z.object({ quantity: z.number().int(), unitCost: moneySchema, exchangeRate: z.string() }),
      ),
    }),
  ),
});
export type OrderResultDto = z.infer<typeof orderResultSchema>;

export const cycleResultSchema = z.object({
  /** Todas as compras da lista. */
  spentMinor: amount,
  /** Custo das unidades que foram para pedidos. */
  allocatedCostMinor: amount,
  /** Custo do que sobrou ou teve baixa. */
  unallocatedCostMinor: amount,
  /** Parte do total dos pedidos que corresponde às unidades desta lista. Nulo sem ver lucro. */
  revenueMinor: amount.nullable(),
  expensesMinor: amount,
  marginMinor: signed.nullable(),
  expenses: z.array(expenseSchema),
  suggestedRates: z.partialRecord(currencySchema, z.string()),
  exchanges: z.array(exchangeSchema),
  /** Taxa média das trocas, que vale para os dólares desta lista. Nula sem troca. */
  listRate: z.string().nullable(),
  /** Compras e despesas desta lista em dólar, em centavos de dólar. */
  usdSpentMinor: amount,
});
export type CycleResultDto = z.infer<typeof cycleResultSchema>;

export const rateSourceSchema = z.enum(RATE_SOURCES);
export const quoteKindSchema = z.enum(QUOTE_KINDS);
const markupPercentSchema = z
  .string()
  .refine(isMarkupPercent, 'Informe uma margem de 0 a 100%, como 4 ou 6,38.');

export const currencyRateInputSchema = z
  .object({
    currency: currencySchema,
    /** Taxa digitada (`manual`) ou a cotação do dia, que se atualiza sozinha. */
    source: rateSourceSchema.default('manual'),
    /** Só no modo manual. `null` volta a sugerir a última taxa usada. */
    rate: exchangeRateSchema.nullable().default(null),
    /** Acrescida à cotação (spread, IOF). Ignorada no modo manual. */
    markupPercent: markupPercentSchema.default('0'),
  })
  .refine((input) => input.source === 'manual' || input.rate === null, {
    path: ['rate'],
    message: 'Com a cotação do dia, a taxa não é digitada.',
  });
export type CurrencyRateInput = z.input<typeof currencyRateInputSchema>;
export type CurrencyRateData = z.output<typeof currencyRateInputSchema>;

/** Reais por dólar que a loja usa agora, para mostrar valores em dólar; `null` sem taxa. */
export const usdRateSchema = z.object({ rate: z.string().nullable() });
export type UsdRateDto = z.infer<typeof usdRateSchema>;

export const marketQuoteSchema = z.object({
  rate: z.string(),
  /** Quem informou a cotação. */
  provider: z.string(),
  /** Hora da cotação segundo a fonte. */
  quotedAt: z.iso.datetime(),
});
export type MarketQuoteDto = z.infer<typeof marketQuoteSchema>;

export const currencyRateSettingSchema = z.object({
  source: rateSourceSchema,
  /** Taxa digitada; nula nos modos automáticos. */
  rate: z.string().nullable(),
  markupPercent: z.string(),
});
export type CurrencyRateSettingDto = z.infer<typeof currencyRateSettingSchema>;

export const currencyRatesSchema = z.object({
  /** O que a loja escolheu para cada moeda; sem entrada, vale a última taxa usada. */
  settings: z.partialRecord(currencySchema, currencyRateSettingSchema),
  /** A taxa que os formulários e as estimativas usam agora. */
  suggested: z.partialRecord(currencySchema, z.string()),
  /** Cotações do dia disponíveis para a moeda base da loja, sem a margem. */
  quotes: z.partialRecord(currencySchema, z.partialRecord(quoteKindSchema, marketQuoteSchema)),
});
export type CurrencyRatesDto = z.infer<typeof currencyRatesSchema>;
