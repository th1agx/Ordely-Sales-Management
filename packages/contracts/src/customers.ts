import { isValidDocument, normalizeDocument } from '@ordely/domain';
import { z } from 'zod';
import { productPreviewSchema } from './catalog.js';
import { optionalText, pageQueryShape, pageSchema, requiredName } from './fields.js';

const email = z
  .union([z.literal(''), z.email('Informe um e-mail válido.').max(254)])
  .nullable()
  .transform((value) => value || null)
  .optional();

/** CPF ou CNPJ, com ou sem pontuação; grava só letras e algarismos. */
const document = z
  .string()
  .trim()
  .max(20)
  .nullable()
  .transform((value) => (value ? normalizeDocument(value) : null))
  .refine((value) => value === null || isValidDocument(value), 'Informe um CPF ou CNPJ válido.')
  .optional();

/** O endereço em partes; a linha `address` é montada delas quando alguma vem preenchida. */
const addressShape = {
  postalCode: optionalText(9),
  street: optionalText(160),
  streetNumber: optionalText(20),
  complement: optionalText(80),
  district: optionalText(80),
  city: optionalText(80),
  state: optionalText(2),
};

export const customerInputSchema = z.object({
  name: requiredName(120),
  document,
  phone: optionalText(30),
  whatsapp: optionalText(30),
  email,
  address: optionalText(300),
  ...addressShape,
  notes: optionalText(1000),
});
export type CustomerInput = z.infer<typeof customerInputSchema>;

export const customerUpdateSchema = customerInputSchema
  .partial()
  .extend({ archived: z.boolean().optional() });
export type CustomerUpdate = z.infer<typeof customerUpdateSchema>;

export const customerSchema = z.object({
  id: z.uuid(),
  /** Número na loja, para o endereço da ficha. */
  number: z.number().int(),
  name: z.string(),
  phone: z.string().nullable(),
  whatsapp: z.string().nullable(),
  email: z.string().nullable(),
  document: z.string().nullable(),
  address: z.string().nullable(),
  postalCode: z.string().nullable(),
  street: z.string().nullable(),
  streetNumber: z.string().nullable(),
  complement: z.string().nullable(),
  district: z.string().nullable(),
  city: z.string().nullable(),
  state: z.string().nullable(),
  notes: z.string().nullable(),
  archived: z.boolean(),
  /** Dados pessoais apagados a pedido do titular (LGPD): fica só o número, sem contato. */
  anonymized: z.boolean(),
});
export type CustomerDto = z.infer<typeof customerSchema>;

/** Na lista: o que a pessoa deve, o que já comprou e os produtos que mais leva. */
export const customerRowSchema = customerSchema.extend({
  orders: z.number().int(),
  lastOrderOn: z.iso.date().nullable(),
  purchasedMinor: z.string(),
  balanceMinor: z.string(),
  products: z.array(productPreviewSchema),
});
export type CustomerRowDto = z.infer<typeof customerRowSchema>;
export const customerPageSchema = pageSchema(customerRowSchema);

export const customerQuerySchema = z.object({
  ...pageQueryShape,
  /** `owing`: clientes ativos com saldo. */
  status: z.enum(['active', 'owing', 'archived']).default('active'),
  /**
   * `recent`: quem comprou há menos tempo primeiro; `balance`: quem mais deve; `purchased`: quem
   * mais comprou. Numa busca, vale a ordem por semelhança.
   */
  sort: z.enum(['name', 'recent', 'balance', 'purchased']).default('name'),
  /** Clientes que já usam este telefone, para o aviso de duplicidade. */
  phone: z.string().trim().max(30).optional(),
});
export type CustomerQuery = z.infer<typeof customerQuerySchema>;
