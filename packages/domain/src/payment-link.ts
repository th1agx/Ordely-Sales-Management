/**
 * Link de pagamento (PRODUCT §6.15, ROADMAP E11): o cliente paga o pedido na página do provedor
 * da loja, e o aviso do provedor dá a baixa. A Ordely não guarda nem repassa dinheiro.
 */

export const PAYMENT_PROVIDERS = ['mercadopago', 'infinitepay', 'ton'] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

/** O menor valor que os provedores com API cobram: R$ 1,00. */
export const MIN_LINK_AMOUNT_MINOR = 100n;

export type LinkRefusal = 'revoked' | 'draft' | 'cancelled' | 'paid' | 'below_minimum' | 'outdated';

/**
 * Por que o link não aceita pagamento agora, ou `null` se aceita. O link nunca cobra mais que o
 * saldo: um valor fixo (sinal) acima dele cai para o saldo. O link do Ton é a exceção: o valor
 * foi digitado no app dele, então com valor acima do saldo o link para de valer (`externalMinor`).
 */
export function linkRefusal(order: {
  revoked: boolean;
  lifecycle: 'draft' | 'confirmed' | 'cancelled';
  balanceMinor: bigint;
  externalMinor?: bigint | null;
}): LinkRefusal | null {
  if (order.revoked) return 'revoked';
  if (order.lifecycle === 'cancelled') return 'cancelled';
  if (order.lifecycle === 'draft') return 'draft';
  if (order.balanceMinor <= 0n) return 'paid';
  if (order.balanceMinor < MIN_LINK_AMOUNT_MINOR) return 'below_minimum';
  if (order.externalMinor != null && order.externalMinor > order.balanceMinor) return 'outdated';
  return null;
}

/** Quanto o link cobra agora: o valor fixo do link (sinal), limitado ao saldo, ou o saldo. */
export function linkAmount(balanceMinor: bigint, fixedMinor: bigint | null): bigint {
  if (fixedMinor === null || fixedMinor > balanceMinor) return balanceMinor;
  return fixedMinor;
}

/**
 * A forma de pagamento da Ordely para o que o provedor informou. Mercado Pago: `payment_type_id`
 * e `payment_method_id`; InfinitePay: `capture_method`.
 */
export function providerPaymentMethod(
  provider: PaymentProvider,
  kind: { type?: string | null; method?: string | null },
): 'pix' | 'card' | 'transfer' | 'other' {
  const type = kind.type ?? '';
  const method = kind.method ?? '';
  if (method === 'pix' || type === 'pix') return 'pix';
  if (provider === 'infinitepay') return type === 'credit_card' ? 'card' : 'other';
  if (['credit_card', 'debit_card', 'prepaid_card'].includes(type)) return 'card';
  if (type === 'bank_transfer') return 'transfer';
  return 'other';
}

/**
 * A InfiniteTag sem o "$", como a InfinitePay a usa no checkout. `null` se não parece uma tag:
 * letras, números, ponto, hífen e sublinhado.
 */
export function infinitePayHandle(value: string): string | null {
  const handle = value.trim().replace(/^\$/, '');
  return /^[A-Za-z0-9._-]{2,40}$/.test(handle) ? handle : null;
}

/** Onde um link do Ton pode estar: o próprio Ton e o grupo Stone, dono dele. */
const TON_LINK_DOMAINS = ['ton.com.br', 'stone.com.br', 'pagar.me'];

/**
 * O link colado do app do Ton, normalizado. `null` se não for https num endereço do Ton ou da
 * Stone: a página de pagamento da loja não pode levar o cliente a um site qualquer.
 */
export function tonLinkUrl(value: string): string | null {
  const text = value.trim();
  const match = /^https:\/\/([a-z0-9.-]+)([/?#]\S*)?$/i.exec(text);
  const host = match?.[1]?.toLowerCase();
  if (!host || text.length > 500) return null;
  const known = TON_LINK_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
  return known ? `https://${host}${match?.[2] ?? ''}` : null;
}
