import { z } from 'zod';
import { optionalText, pageQueryShape, pageSchema, requiredName } from './fields.js';
import { moneySchema } from './money.js';

export const categoryInputSchema = z.object({ name: requiredName(60) });
export type CategoryInput = z.infer<typeof categoryInputSchema>;

export const categorySchema = z.object({ id: z.uuid(), name: z.string() });
export type CategoryDto = z.infer<typeof categorySchema>;
export const categoryListSchema = z.array(categorySchema);

const positiveAmount = z.string().regex(/^\d{1,15}$/, 'Informe um valor válido.');

export const productInputSchema = z.object({
  name: requiredName(160),
  brand: optionalText(60),
  description: optionalText(1000),
  categoryId: z.uuid().nullable().optional(),
  estimatedCost: moneySchema.extend({ amountMinor: positiveAmount }).nullable().optional(),
  /** Na moeda base da organização. */
  suggestedPriceMinor: positiveAmount.nullable().optional(),
});
export type ProductInput = z.infer<typeof productInputSchema>;

export const productUpdateSchema = productInputSchema
  .partial()
  .extend({ active: z.boolean().optional() });
export type ProductUpdate = z.infer<typeof productUpdateSchema>;

export const productSchema = z.object({
  id: z.uuid(),
  /** Número na loja, para o endereço da ficha. */
  number: z.number().int(),
  name: z.string(),
  sku: z.string(),
  brand: z.string().nullable(),
  description: z.string().nullable(),
  category: categorySchema.nullable(),
  estimatedCost: moneySchema.nullable(),
  suggestedPriceMinor: z.string().nullable(),
  active: z.boolean(),
  /** Muda a cada foto nova; nulo sem foto. */
  photoVersion: z.string().nullable(),
});
export type ProductDto = z.infer<typeof productSchema>;

/** O produto como aparece nas listas: nome e foto. */
export const productPreviewSchema = z.object({
  productId: z.uuid(),
  name: z.string(),
  photoVersion: z.string().nullable(),
});
export type ProductPreviewDto = z.infer<typeof productPreviewSchema>;

/** Fotos dos produtos: mesmos formatos e teto da logo da loja. */
export const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const PHOTO_MAX_BYTES = 256 * 1024;
export const productPageSchema = pageSchema(productSchema);

/** Código que o próximo produto deve receber; só a criação o confirma. */
export const nextSkuSchema = z.object({ sku: z.string() });
export type NextSkuDto = z.infer<typeof nextSkuSchema>;

export const productQuerySchema = z.object({
  ...pageQueryShape,
  status: z.enum(['active', 'inactive', 'all']).default('active'),
  categoryId: z.uuid().optional(),
  /** Sem busca; com busca, vale a ordem por semelhança. Sem preço vai para o fim. */
  sort: z.enum(['name', 'newest', 'price_desc', 'price_asc']).default('name'),
});
export type ProductQuery = z.infer<typeof productQuerySchema>;
