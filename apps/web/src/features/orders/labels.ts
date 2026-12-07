import type { PaymentMethodDto } from '@ordely/contracts';
import {
  type CurrencyCode,
  convertBack,
  isCurrencyCode,
  money,
  parseExchangeRate,
} from '@ordely/domain';
import { formatMoney } from '@/lib/format';

export const paymentMethodLabels: Record<PaymentMethodDto, string> = {
  pix: 'Pix',
  cash: 'Dinheiro',
  card: 'Cartão',
  transfer: 'Transferência',
  other: 'Outro',
};

export const asCurrency = (code: string): CurrencyCode => (isCurrencyCode(code) ? code : 'BRL');

/** Valor que veio da API, em unidades mínimas, formatado na moeda do pedido. */
export const amountIn = (currency: string) => (minor: string | bigint) =>
  formatMoney(money(BigInt(minor), asCurrency(currency)));

/**
 * O mesmo valor em dólar, pela taxa de agora (PRODUCT §6.9): só uma referência, que não é gravada.
 * `null` sem taxa ou quando o valor já está em dólar.
 */
export const usdIn =
  (currency: string, rate: string | null | undefined) =>
  (minor: string | bigint): string | null =>
    rate && currency !== 'USD'
      ? `≈ ${formatMoney(
          convertBack(money(BigInt(minor), asCurrency(currency)), 'USD', parseExchangeRate(rate)),
        )}`
      : null;

/** A taxa usada, para quem lê conferir a conta: "US$ 1,00 = R$ 5,4321". */
export const usdRateText = (currency: string, rate: string | null | undefined): string | null =>
  rate && currency !== 'USD'
    ? `${formatMoney(money(100n, 'USD'))} = ${new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: asCurrency(currency),
        maximumFractionDigits: 4,
      }).format(rate as `${number}`)}`
    : null;

/** Para textos corridos: "R$ 10,00 (≈ US$ 1,84)". */
export const withUsd = (text: string, usd: string | null) => (usd ? `${text} (${usd})` : text);

export const balanceOf = (order: { lifecycle: string; totalMinor: string; paidMinor: string }) =>
  order.lifecycle === 'confirmed' ? BigInt(order.totalMinor) - BigInt(order.paidMinor) : 0n;

/** Adiantamento é o pagamento feito antes de qualquer entrega (PRODUCT §6.8). */
export function isAdvance(
  payment: { paidAt: string },
  deliveries: readonly { deliveredAt: string; revertedAt: string | null }[],
): boolean {
  return deliveries
    .filter((delivery) => !delivery.revertedAt)
    .every((delivery) => Date.parse(payment.paidAt) < Date.parse(delivery.deliveredAt));
}

/** Só o que a loja aceita, na ordem de sempre. */
export const acceptedMethods = (accepted: readonly PaymentMethodDto[]) =>
  (Object.entries(paymentMethodLabels) as [PaymentMethodDto, string][])
    .filter(([value]) => accepted.includes(value))
    .map(([value, label]) => ({ value, label }));
