import { type CustomerDto, customerInputSchema } from '@ordely/contracts';
import {
  formatDocument,
  isCompletePhone,
  isCompletePostalCode,
  isValidDocument,
  maskPostalCode,
  normalizeDocument,
} from '@ordely/domain';
import { z } from 'zod';
import { formatPhone } from '@/lib/format';

/** Opcional, mas completo quando preenchido; vazio vira `null`, como na API. */
const optionalComplete = (complete: (value: string) => boolean, message: string) =>
  z
    .string()
    .trim()
    .refine((value) => !value || complete(value), message)
    .transform((value) => value || null);

/**
 * O cadastro na tela pede mais que a API: o documento é obrigatório aqui, mas não para os
 * clientes que chegam por integração, e cada campo precisa estar completo.
 */
export const customerFormSchema = customerInputSchema.omit({ address: true }).extend({
  document: z
    .string()
    .trim()
    .min(1, 'Informe o CPF ou CNPJ.')
    .refine(
      (value) => !value || isValidDocument(value),
      'Confira o CPF ou CNPJ: os dígitos não batem.',
    )
    .transform(normalizeDocument),
  whatsapp: optionalComplete(isCompletePhone, 'Informe o WhatsApp com DDD.'),
  phone: optionalComplete(isCompletePhone, 'Informe o telefone com DDD.'),
  postalCode: optionalComplete(isCompletePostalCode, 'O CEP tem 8 algarismos.'),
  state: optionalComplete((value) => /^[a-z]{2}$/i.test(value), 'Use a sigla, como MG.'),
});

export type CustomerFormValues = z.input<typeof customerFormSchema>;

export const customerFormValues = (
  customer: CustomerDto | null,
  name = '',
): CustomerFormValues => ({
  name: customer?.name ?? name,
  document: customer?.document ? formatDocument(customer.document) : '',
  whatsapp: customer?.whatsapp ? formatPhone(customer.whatsapp) : '',
  phone: customer?.phone ? formatPhone(customer.phone) : '',
  email: customer?.email ?? '',
  postalCode: customer?.postalCode ? maskPostalCode(customer.postalCode) : '',
  street: customer?.street ?? '',
  streetNumber: customer?.streetNumber ?? '',
  complement: customer?.complement ?? '',
  district: customer?.district ?? '',
  city: customer?.city ?? '',
  state: customer?.state ?? '',
  notes: customer?.notes ?? '',
});

/** O endereço que o CEP descreve, pelo ViaCEP; `null` quando o CEP não existe. */
export async function lookUpPostalCode(postalCode: string, signal?: AbortSignal) {
  const digits = postalCode.replace(/\D/g, '');
  const response = await fetch(
    `https://viacep.com.br/ws/${digits}/json/`,
    signal ? { signal } : {},
  );
  if (!response.ok) return null;
  const found = (await response.json()) as {
    erro?: boolean | string;
    logradouro?: string;
    bairro?: string;
    localidade?: string;
    uf?: string;
  };
  if (found.erro) return null;
  return {
    street: found.logradouro ?? '',
    district: found.bairro ?? '',
    city: found.localidade ?? '',
    state: found.uf ?? '',
  };
}
