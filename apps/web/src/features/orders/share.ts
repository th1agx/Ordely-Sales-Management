import type { OrderDto, OrderSummaryDto, OrganizationDto } from '@ordely/contracts';
import { amountIn, balanceOf, usdIn, usdRateText } from './labels';

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

type Store = Pick<OrganizationDto, 'name' | 'messageGreeting' | 'messageFooter'>;

const greeting = (store: Store, customer: string) =>
  (store.messageGreeting ?? 'Olá, {nome}.').replaceAll('{nome}', firstName(customer));

const footer = (store: Store) => (store.messageFooter ? ['', store.messageFooter] : []);

/**
 * Texto de "Enviar proposta" (PRODUCT §6.11): cada item com o valor em reais e, com taxa, em
 * dólar; o total em negrito (asteriscos do WhatsApp), que é o que o cliente paga.
 */
export function orderSummaryText(order: OrderDto, store: Store, usdRate?: string | null): string {
  const amount = amountIn(order.currency);
  const usd = usdIn(order.currency, usdRate);
  const dollars = (minor: string | bigint) => {
    const value = usd(minor);
    return value ? ` (${value})` : '';
  };
  const money = (minor: string | bigint) => `${amount(minor)}${dollars(minor)}`;
  const lines = [
    `${greeting(store, order.customer.name)} Pedido #${order.number} na ${store.name}:`,
    '',
    ...order.items.map(
      (item) => `${item.quantity}x ${item.productName} - ${money(item.subtotalMinor)}`,
    ),
  ];
  if (order.discountMinor !== '0') lines.push(`Desconto - ${money(order.discountMinor)}`);
  if (order.feeMinor !== '0') lines.push(`Taxa - ${money(order.feeMinor)}`);
  lines.push('', `*Total: ${amount(order.totalMinor)}*${dollars(order.totalMinor)}`);
  if (order.paidMinor !== '0') {
    lines.push(`Pago: ${money(order.paidMinor)}`);
    if (order.lifecycle === 'confirmed') lines.push(`Saldo: ${money(balanceOf(order))}`);
  }
  if (order.lifecycle === 'cancelled') lines.push('Pedido cancelado.');
  const rate = usdRateText(order.currency, usdRate);
  if (rate) lines.push('', `Dólar: ${rate}. O pagamento é em reais.`);
  return [...lines, ...footer(store)].join('\n');
}

/** Texto de "Enviar saldo": os pedidos confirmados que ainda têm o que receber. */
export function balanceText(
  customerName: string,
  orders: readonly OrderSummaryDto[],
  store: Store,
  totalMinor: string,
): string {
  const amount = amountIn(orders[0]?.currency ?? 'BRL');
  return [
    `${greeting(store, customerName)} Seus pedidos em aberto na ${store.name}:`,
    '',
    ...orders.map(
      (order) =>
        `#${order.number}: total ${amount(order.totalMinor)}, saldo ${amount(balanceOf(order))}`,
    ),
    '',
    `Saldo total: ${amount(totalMinor)}`,
    ...footer(store),
  ].join('\n');
}

/** Sem número em formato internacional, o WhatsApp pergunta para quem enviar. */
export function whatsappUrl(phone: string | null, text: string): string {
  const number = phone?.startsWith('+') ? phone.slice(1) : '';
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
