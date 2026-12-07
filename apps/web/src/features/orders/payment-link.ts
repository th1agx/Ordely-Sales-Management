import type { OrderDto, OrganizationDto, PaymentLinkDto } from '@ordely/contracts';
import { MIN_LINK_AMOUNT_MINOR } from '@ordely/domain';
import { amountIn, balanceOf } from './labels';

/** O link vale para pedidos confirmados, em reais, com saldo de pelo menos R$ 1,00. */
export function linkAvailable(order: OrderDto): boolean {
  return (
    order.lifecycle === 'confirmed' &&
    order.currency === 'BRL' &&
    balanceOf(order) >= MIN_LINK_AMOUNT_MINOR
  );
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** A mensagem que acompanha o link; quem envia confere antes. */
export function paymentLinkText(
  order: OrderDto,
  store: Pick<OrganizationDto, 'name'>,
  link: PaymentLinkDto,
  /** O valor cobrado em dólar, quando há taxa. */
  usd: string | null = null,
): string {
  const amount = amountIn(order.currency);
  const value = link.amountMinor ?? String(balanceOf(order));
  return [
    `Olá, ${firstName(order.customer.name)}. Para pagar o pedido #${order.number} na ${store.name} (${amount(value)}${usd ? `, ${usd}` : ''}), use este link:`,
    link.url,
  ].join('\n');
}

/** Sinais sugeridos: 30% e 50% do saldo, em reais redondos, quando cabem no link. */
export function depositOptions(balanceMinor: bigint): { label: string; amount: bigint }[] {
  return [30n, 50n]
    .map((percent) => ({
      label: `${percent}%`,
      amount: ((balanceMinor * percent) / 100n / 100n) * 100n,
    }))
    .filter(({ amount }) => amount >= MIN_LINK_AMOUNT_MINOR && amount < balanceMinor);
}

/** O endereço como a pessoa lê: sem o https://. */
export const linkDisplay = (url: string) => url.replace(/^https?:\/\//, '');
