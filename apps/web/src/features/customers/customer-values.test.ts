import { describe, expect, it } from 'vitest';
import { customerFormSchema, customerFormValues } from './customer-values';

const filled = { ...customerFormValues(null, 'João'), document: '529.982.247-25' };
const problems = (values: Record<string, string>) => {
  const result = customerFormSchema.safeParse({ ...filled, ...values });
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((i) => [i.path[0], i.message]));
};

describe('customerFormSchema', () => {
  it('accepts an empty document but checks the digits when filled', () => {
    expect(problems({ document: '' })).toEqual({});
    expect(customerFormSchema.parse({ ...filled, document: '' }).document).toBeNull();
    expect(problems({ document: '529.982.247-24' })).toHaveProperty('document');
    expect(problems({})).toEqual({});
  });

  it('asks for the area code in the phones and a full postal code', () => {
    expect(problems({ whatsapp: '313142' })).toEqual({ whatsapp: 'Informe o WhatsApp com DDD.' });
    expect(problems({ phone: '(31) 3142-1234', whatsapp: '(31) 99988-7766' })).toEqual({});
    expect(problems({ postalCode: '3011' })).toEqual({ postalCode: 'O CEP tem 8 algarismos.' });
    expect(problems({ state: 'Minas' })).toEqual({ state: 'Use a sigla, como MG.' });
  });

  it('sends the document without punctuation and empty fields as null', () => {
    const result = customerFormSchema.parse(filled);
    expect(result).toMatchObject({ document: '52998224725', whatsapp: null, postalCode: null });
  });
});
