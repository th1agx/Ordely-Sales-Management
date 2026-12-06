/**
 * CPF e CNPJ do cliente. Desde julho de 2026 o CNPJ pode ter letras nas 12 primeiras posições
 * (IN RFB 2.229/2024); os dois dígitos verificadores continuam numéricos. Cada caractere vale o
 * código ASCII menos 48: os algarismos valem o que são, e "A" vale 17.
 */
export type DocumentKind = 'cpf' | 'cnpj';

const CPF_LENGTH = 11;
const CNPJ_LENGTH = 14;

/** Só letras e algarismos, em maiúsculas: a forma em que o documento é gravado. */
export const normalizeDocument = (raw: string): string =>
  raw.replace(/[^0-9a-z]/gi, '').toUpperCase();

const valueOf = (char: string) => char.charCodeAt(0) - 48;

function checkDigit(body: string, weights: readonly number[]): number {
  const sum = [...body].reduce((total, char, index) => total + valueOf(char) * weights[index]!, 0);
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

const descending = (from: number, length: number) =>
  Array.from({ length }, (_, index) => from - index);

function validCpf(digits: string): boolean {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  const first = checkDigit(digits.slice(0, 9), descending(10, 9));
  const second = checkDigit(digits.slice(0, 10), descending(11, 10));
  return digits.endsWith(`${first}${second}`);
}

// Pesos do CNPJ: 5 a 2 e depois 9 a 2, com mais um 6 à frente no segundo dígito.
const CNPJ_FIRST = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const CNPJ_SECOND = [6, ...CNPJ_FIRST];

function validCnpj(value: string): boolean {
  if (!/^[0-9A-Z]{12}\d{2}$/.test(value) || /^(\d)\1{13}$/.test(value)) return false;
  const first = checkDigit(value.slice(0, 12), CNPJ_FIRST);
  const second = checkDigit(value.slice(0, 13), CNPJ_SECOND);
  return value.endsWith(`${first}${second}`);
}

/** O tipo pelo tamanho: 11 caracteres são CPF, 14 são CNPJ. */
export function documentKind(raw: string): DocumentKind | null {
  const value = normalizeDocument(raw);
  if (value.length === CPF_LENGTH) return 'cpf';
  if (value.length === CNPJ_LENGTH) return 'cnpj';
  return null;
}

export function isValidDocument(raw: string): boolean {
  const value = normalizeDocument(raw);
  const kind = documentKind(value);
  if (kind === 'cpf') return validCpf(value);
  if (kind === 'cnpj') return validCnpj(value);
  return false;
}

/**
 * A máscara aplicada enquanto se digita: CPF (000.000.000-00) até 11 algarismos, CNPJ
 * (00.000.000/0000-00) a partir daí ou assim que aparece uma letra.
 */
export function maskDocument(raw: string): string {
  const value = normalizeDocument(raw).slice(0, CNPJ_LENGTH);
  const cnpj = value.length > CPF_LENGTH || /[A-Z]/.test(value);
  const groups = cnpj ? [2, 3, 3, 4, 2] : [3, 3, 3, 2];
  const separators = cnpj ? ['.', '.', '/', '-'] : ['.', '.', '-'];
  let result = '';
  let start = 0;
  groups.forEach((size, index) => {
    const part = value.slice(start, start + size);
    if (!part) return;
    if (index > 0) result += separators[index - 1];
    result += part;
    start += size;
  });
  return result;
}

/** Para mostrar um documento gravado. */
export const formatDocument = (stored: string): string => maskDocument(stored);

/**
 * A máscara de telefone enquanto se digita: (00) 0000-0000 ou (00) 00000-0000. Com `+` no
 * começo é um número de outro país, e fica como foi digitado.
 */
export function maskPhone(raw: string): string {
  if (raw.trim().startsWith('+')) return `+${raw.replace(/[^\d ]/g, '').trimStart()}`;
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (!digits) return '';
  if (digits.length <= 2) return `(${digits}`;
  const area = `(${digits.slice(0, 2)}) `;
  const rest = digits.slice(2);
  // Nove algarismos depois do DDD: celular, 5 + 4. Até oito: fixo, 4 + 4.
  const split = rest.length > 8 ? 5 : 4;
  return rest.length > split
    ? `${area}${rest.slice(0, split)}-${rest.slice(split)}`
    : `${area}${rest}`;
}

/** Telefone completo: DDD e número no Brasil, ou um número internacional com `+`. */
export function isCompletePhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (raw.trim().startsWith('+')) return digits.length >= 8 && digits.length <= 15;
  return digits.length === 10 || digits.length === 11;
}

/**
 * O documento com parte escondida, para listas: CPF `***.982.247-**`, CNPJ
 * `**.222.333/0001-**`. Basta para distinguir dois clientes de mesmo nome sem expor o número.
 */
export function hideDocument(stored: string): string {
  const shown = maskDocument(stored);
  const value = normalizeDocument(stored);
  if (value.length === CPF_LENGTH) return `***${shown.slice(3, -2)}**`;
  if (value.length === CNPJ_LENGTH) return `**${shown.slice(2, -2)}**`;
  return shown;
}
