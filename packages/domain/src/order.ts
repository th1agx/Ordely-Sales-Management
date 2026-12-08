import { divideRoundHalfAwayFromZero } from './rounding.js';

export type Discount =
  | { readonly type: 'amount'; readonly amountMinor: bigint }
  | { readonly type: 'percent'; readonly basisPoints: number };

export interface PricedItem {
  readonly quantity: number;
  readonly unitPriceMinor: bigint;
  /** Taxa por unidade, quando a taxa é cobrada por produto e não no pedido. */
  readonly unitFeeMinor?: bigint;
}

export interface OrderTotals {
  readonly subtotalMinor: bigint;
  readonly discountMinor: bigint;
  /** Taxa cobrada do cliente por cima dos itens. */
  readonly feeMinor: bigint;
  readonly totalMinor: bigint;
}

export const itemSubtotal = ({ quantity, unitPriceMinor }: PricedItem): bigint =>
  unitPriceMinor * BigInt(quantity);

/** A soma das taxas por produto; zero quando nenhum item tem taxa própria. */
export const itemFees = (items: readonly PricedItem[]): bigint =>
  items.reduce((sum, item) => sum + (item.unitFeeMinor ?? 0n) * BigInt(item.quantity), 0n);

const adjustment = (value: Discount | null, baseMinor: bigint): bigint =>
  value === null
    ? 0n
    : value.type === 'amount'
      ? value.amountMinor
      : divideRoundHalfAwayFromZero(baseMinor * BigInt(value.basisPoints), 10_000n);

/**
 * Totais do pedido (PRODUCT §6.4). O percentual vira valor aqui, arredondado meio para cima,
 * e é o valor que fica guardado. A taxa tem o mesmo formato do desconto e o percentual dela
 * incide sobre o subtotal já com o desconto. Com taxa em algum item, a taxa do pedido é a soma
 * delas e a do pedido inteiro é ignorada. Devolve `null` quando o desconto passa do subtotal.
 */
export function orderTotals(
  items: readonly PricedItem[],
  discount: Discount | null = null,
  fee: Discount | null = null,
): OrderTotals | null {
  const subtotalMinor = items.reduce((sum, item) => sum + itemSubtotal(item), 0n);
  const discountMinor = adjustment(discount, subtotalMinor);
  if (discountMinor < 0n || discountMinor > subtotalMinor) return null;
  const byItem = itemFees(items);
  const feeMinor = byItem > 0n ? byItem : adjustment(fee, subtotalMinor - discountMinor);
  if (feeMinor < 0n) return null;
  return {
    subtotalMinor,
    discountMinor,
    feeMinor,
    totalMinor: subtotalMinor - discountMinor + feeMinor,
  };
}

/** Tempo em que um pagamento digitado errado ainda pode ser excluído (PRODUCT §6.8). */
export const PAYMENT_DELETION_WINDOW_MS = 10 * 60 * 1000;

export const canStillDeletePayment = (recordedAt: Date, now: Date): boolean =>
  now.getTime() - recordedAt.getTime() <= PAYMENT_DELETION_WINDOW_MS;
