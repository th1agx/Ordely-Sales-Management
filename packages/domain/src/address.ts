/** O endereço do cliente em partes, como o CEP o descreve. */
export interface AddressParts {
  postalCode?: string | null | undefined;
  street?: string | null | undefined;
  number?: string | null | undefined;
  complement?: string | null | undefined;
  district?: string | null | undefined;
  city?: string | null | undefined;
  state?: string | null | undefined;
}

/** A máscara do CEP enquanto se digita: 00000-000. */
export function maskPostalCode(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

export const isCompletePostalCode = (raw: string): boolean => raw.replace(/\D/g, '').length === 8;

/**
 * O endereço numa linha, para quem só lê: pedido, recibo e ficha.
 * "Rua das Flores, 120 - apto 3, Centro, Belo Horizonte - MG, 30110-000".
 */
export function composeAddress(parts: AddressParts): string | null {
  const clean = (value: string | null | undefined) => value?.trim() || '';
  const street = [clean(parts.street), clean(parts.number)].filter(Boolean).join(', ');
  const line = [street, clean(parts.complement)].filter(Boolean).join(' - ');
  const place = [clean(parts.city), clean(parts.state).toUpperCase()].filter(Boolean).join(' - ');
  const postal = clean(parts.postalCode) ? maskPostalCode(clean(parts.postalCode)) : '';
  const text = [line, clean(parts.district), place, postal].filter(Boolean).join(', ');
  return text || null;
}
