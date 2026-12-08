import type { DiscountInput, OrderDto, OrderItemInput } from '@ordely/contracts';
import { type Discount, orderTotals } from '@ordely/domain';

export interface DraftItem {
  /** Identifica a linha na tela, antes de o item existir no servidor. */
  key: string;
  id?: string;
  productId: string;
  name: string;
  sku: string;
  quantity: number;
  unitPriceMinor: bigint;
  /** Taxa por unidade, calculada ao enviar quando a taxa é por produto. */
  unitFeeMinor?: bigint;
  /** O que foi digitado na taxa deste produto: valor por unidade ou percentual. */
  feeMinor?: bigint;
  feePercent?: string;
  /** O preço como foi digitado em dólar; vazio quando o preço veio em reais. */
  usdMinor?: bigint;
  /** O preço sugerido do cadastro, mostrado junto do item; o do pedido pode ser outro. */
  listPriceMinor?: bigint | null;
  /** Abaixo disto há unidades alocadas ou entregues (PRODUCT §6.4). */
  minimum: number;
}

export interface DiscountValues {
  kind: 'amount' | 'percent';
  amountMinor: bigint;
  percent: string;
}

export const NO_DISCOUNT: DiscountValues = { kind: 'amount', amountMinor: 0n, percent: '' };

const PERCENT_PATTERN = /^\d{1,3}(,\d{1,2})?$/;

/** `null` é um percentual mal escrito ou acima de 100. */
export function discountOf({ kind, amountMinor, percent }: DiscountValues): Discount | null {
  if (kind === 'amount') return { type: 'amount', amountMinor };
  if (percent === '') return { type: 'percent', basisPoints: 0 };
  if (!PERCENT_PATTERN.test(percent)) return null;
  const basisPoints = Math.round(Number(percent.replace(',', '.')) * 100);
  return basisPoints <= 10_000 ? { type: 'percent', basisPoints } : null;
}

export function discountInput(values: DiscountValues): DiscountInput | null {
  const discount = discountOf(values);
  if (!discount) return null;
  if (discount.type === 'percent') {
    return discount.basisPoints > 0 ? discount : null;
  }
  return discount.amountMinor > 0n
    ? { type: 'amount', amountMinor: String(discount.amountMinor) }
    : null;
}

export type FeeScope = 'order' | 'item';

/**
 * A taxa por unidade de cada item: o valor digitado, ou o percentual sobre o preço da unidade.
 * Com a taxa no pedido, nenhum item leva taxa. `null` é um percentual mal escrito.
 */
export function withUnitFees(
  items: readonly DraftItem[],
  scope: FeeScope,
  kind: DiscountValues['kind'],
): DraftItem[] | null {
  const priced: DraftItem[] = [];
  for (const item of items) {
    if (scope === 'order') {
      priced.push({ ...item, unitFeeMinor: 0n });
      continue;
    }
    const fee = discountOf({
      kind,
      amountMinor: item.feeMinor ?? 0n,
      percent: item.feePercent ?? '',
    });
    if (!fee) return null;
    // A mesma conta do total do pedido, para uma unidade.
    priced.push({
      ...item,
      unitFeeMinor: orderTotals([{ ...item, quantity: 1, unitFeeMinor: 0n }], null, fee)!.feeMinor,
    });
  }
  return priced;
}

export const totalsOf = (
  items: readonly DraftItem[],
  discount: DiscountValues,
  fee: DiscountValues = NO_DISCOUNT,
) => {
  const parsed = discountOf(discount);
  const parsedFee = discountOf(fee);
  return parsed && parsedFee ? orderTotals(items, parsed, parsedFee) : null;
};

export const itemInput = (item: DraftItem): OrderItemInput => ({
  ...(item.id ? { id: item.id } : {}),
  productId: item.productId,
  quantity: item.quantity,
  unitPriceMinor: String(item.unitPriceMinor),
  unitFeeMinor: String(item.unitFeeMinor ?? 0n),
});

export const draftItemsOf = (order: OrderDto): DraftItem[] =>
  order.items.map((item) => ({
    key: item.id,
    id: item.id,
    productId: item.productId,
    name: item.productName,
    sku: item.sku,
    quantity: item.quantity,
    unitPriceMinor: BigInt(item.unitPriceMinor),
    unitFeeMinor: BigInt(item.unitFeeMinor),
    feeMinor: BigInt(item.unitFeeMinor),
    minimum: Math.max(1, item.allocatedQuantity, item.deliveredQuantity),
  }));

/** A primeira razão para não salvar, na ordem em que a tela é preenchida. */
/** O campo que precisa de correção, para marcá-lo ao lado da mensagem. */
export type OrderField = 'customer' | 'items' | 'price' | 'discount' | 'fee' | 'advance';

export interface OrderProblem {
  field: OrderField;
  message: string;
  /** Com `price`, o primeiro item sem preço. */
  itemKey?: string;
}

export function problemWith(input: {
  customerId: string | undefined;
  items: readonly DraftItem[];
  discount: DiscountValues;
  fee?: DiscountValues;
  advanceMinor: bigint;
  draft: boolean;
}): OrderProblem | null {
  if (!input.customerId) return { field: 'customer', message: 'Escolha ou crie o cliente.' };
  if (input.items.length === 0) {
    return { field: 'items', message: 'Adicione ao menos um produto.' };
  }
  const unpriced = input.draft ? undefined : input.items.find((item) => item.unitPriceMinor === 0n);
  if (unpriced) {
    return {
      field: 'price',
      message: 'Informe o preço de todos os produtos.',
      itemKey: unpriced.key,
    };
  }
  if (!discountOf(input.discount)) {
    return { field: 'discount', message: 'Informe um percentual entre 0 e 100.' };
  }
  if (input.fee && !discountOf(input.fee)) {
    return { field: 'fee', message: 'Informe a taxa em percentual, entre 0 e 100.' };
  }
  const totals = totalsOf(input.items, input.discount, input.fee);
  if (!totals)
    return { field: 'discount', message: 'O desconto não pode ser maior que o subtotal.' };
  if (input.draft && input.advanceMinor > 0n) {
    return { field: 'advance', message: 'Um rascunho não recebe adiantamento.' };
  }
  if (input.advanceMinor > totals.totalMinor) {
    return { field: 'advance', message: 'O adiantamento não pode ser maior que o total.' };
  }
  return null;
}
