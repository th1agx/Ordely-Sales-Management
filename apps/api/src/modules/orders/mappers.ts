import {
  type OrderDto,
  type OrderSummaryDto,
  type PaymentDto,
  type UnappliedPaymentDto,
  externalInfoSchema,
} from '@ordely/contracts';
import { PAYMENT_DELETION_WINDOW_MS, canStillDeletePayment, itemSubtotal } from '@ordely/domain';
import { photoVersionOf } from '../catalog/photo.js';

export const customerSelect = { id: true, name: true, phone: true, whatsapp: true } as const;

const ascending = 'asc' as const;

export const detailInclude = {
  customer: { select: customerSelect },
  items: {
    orderBy: { position: ascending },
    include: {
      product: { select: { sku: true, photo: { select: { updatedAt: true } } } },
      cycle: { select: { id: true, name: true } },
    },
  },
  payments: { orderBy: [{ paidAt: ascending }, { createdAt: ascending }] },
  deliveries: { include: { items: true }, orderBy: { deliveredAt: ascending } },
};

interface OrderRow {
  id: string;
  number: number;
  customer: { id: string; name: string; phone: string | null; whatsapp: string | null };
  lifecycle: OrderDto['lifecycle'];
  fulfillmentStatus: OrderDto['fulfillmentStatus'];
  financialStatus: OrderDto['financialStatus'];
  currency: string;
  totalMinor: bigint;
  paidMinor: bigint;
  expectedFulfillmentDate: Date | null;
  createdAt: Date;
}

interface PaymentRow {
  id: string;
  amountMinor: bigint;
  method: PaymentDto['method'];
  paidAt: Date;
  notes: string | null;
  transactionId: string | null;
  refundOfPaymentId: string | null;
  idempotencyKey: string;
  createdAt: Date;
}

interface OrderDetailRow extends OrderRow {
  /** JSON do banco: confere o formato antes de mostrar. */
  external: unknown;
  subtotalMinor: bigint;
  discountMinor: bigint;
  feeMinor: bigint;
  notes: string | null;
  cancellationReason: string | null;
  updatedAt: Date;
  items: {
    id: string;
    productId: string;
    productName: string;
    product: { sku: string; photo: { updatedAt: Date } | null };
    cycle: { id: string; name: string } | null;
    quantity: number;
    allocatedQuantity: number;
    deliveredQuantity: number;
    unitPriceMinor: bigint;
    unitFeeMinor: bigint;
  }[];
  payments: PaymentRow[];
  deliveries: {
    id: string;
    deliveredAt: Date;
    deliveredById: string;
    revertedAt: Date | null;
    items: { orderItemId: string; quantity: number }[];
  }[];
}

/** O que não está no pedido, mas aparece junto dele. */
export interface OrderContext {
  /** Sobra disponível por produto. */
  leftovers: ReadonlyMap<string, number>;
  userNames: ReadonlyMap<string, string>;
  /** Pagamentos pelo link que não couberam no pedido e esperam a loja. */
  unapplied: UnappliedPaymentDto[];
}

const baseOf = (row: OrderRow) => ({
  id: row.id,
  number: row.number,
  customer: row.customer,
  lifecycle: row.lifecycle,
  fulfillmentStatus: row.fulfillmentStatus,
  financialStatus: row.financialStatus,
  currency: row.currency,
  totalMinor: String(row.totalMinor),
  paidMinor: String(row.paidMinor),
  expectedDate: row.expectedFulfillmentDate?.toISOString().slice(0, 10) ?? null,
  createdAt: row.createdAt.toISOString(),
});

/** O que a lista precisa de cada item: o resumo das unidades e os três primeiros. */
export const summaryItems = {
  orderBy: { position: ascending },
  select: {
    productId: true,
    productName: true,
    quantity: true,
    allocatedQuantity: true,
    deliveredQuantity: true,
    product: { select: { photo: { select: { updatedAt: true } } } },
  },
};

interface SummaryItem {
  productId: string;
  productName: string;
  quantity: number;
  allocatedQuantity: number;
  deliveredQuantity: number;
  product: { photo: { updatedAt: Date } | null };
}

const total = (items: readonly SummaryItem[], pick: (item: SummaryItem) => number) =>
  items.reduce((sum, item) => sum + pick(item), 0);

export const toSummary = (row: OrderRow & { items: SummaryItem[] }): OrderSummaryDto => ({
  ...baseOf(row),
  itemCount: row.items.length,
  units: total(row.items, (item) => item.quantity),
  allocatedUnits: total(row.items, (item) => item.allocatedQuantity),
  deliveredUnits: total(row.items, (item) => item.deliveredQuantity),
  preview: row.items.slice(0, 3).map((item) => ({
    productId: item.productId,
    name: item.productName,
    quantity: item.quantity,
    photoVersion: photoVersionOf(item.product.photo),
  })),
});

/**
 * O pagamento que entrou pelo link do Mercado Pago tem a chave `mercadopago:<id>`; só ele volta ao
 * cliente pela Ordely. Estorno e pagamento registrado à mão não têm provedor.
 */
export function providerOf(
  payment: Pick<PaymentRow, 'idempotencyKey' | 'refundOfPaymentId'>,
): 'mercadopago' | null {
  return payment.refundOfPaymentId === null && payment.idempotencyKey.startsWith('mercadopago:')
    ? 'mercadopago'
    : null;
}

/** Quanto de cada pagamento ainda não foi estornado. */
export function refundableOf(payment: PaymentRow, payments: readonly PaymentRow[]): bigint {
  if (payment.amountMinor < 0n) return 0n;
  return payments
    .filter((other) => other.refundOfPaymentId === payment.id)
    .reduce((rest, refund) => rest + refund.amountMinor, payment.amountMinor);
}

export function toDetail(row: OrderDetailRow, context: OrderContext, now = new Date()): OrderDto {
  const names = new Map(row.items.map((item) => [item.id, item.productName]));
  const wanted = (item: OrderDetailRow['items'][number]) =>
    row.lifecycle === 'confirmed' ? item.quantity - item.allocatedQuantity : 0;
  const refunded = new Set(row.payments.map((payment) => payment.refundOfPaymentId));
  return {
    ...baseOf(row),
    subtotalMinor: String(row.subtotalMinor),
    discountMinor: String(row.discountMinor),
    feeMinor: String(row.feeMinor),
    notes: row.notes,
    cancellationReason: row.cancellationReason,
    external: externalInfoSchema.safeParse(row.external).data ?? null,
    version: row.updatedAt.toISOString(),
    items: row.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      sku: item.product.sku,
      quantity: item.quantity,
      allocatedQuantity: item.allocatedQuantity,
      deliveredQuantity: item.deliveredQuantity,
      unitPriceMinor: String(item.unitPriceMinor),
      unitFeeMinor: String(item.unitFeeMinor),
      subtotalMinor: String(itemSubtotal(item)),
      leftoverAvailable: Math.min(wanted(item), context.leftovers.get(item.productId) ?? 0),
      cycle: item.cycle,
      photoVersion: photoVersionOf(item.product.photo),
    })),
    deliveries: row.deliveries.map((delivery) => ({
      id: delivery.id,
      deliveredAt: delivery.deliveredAt.toISOString(),
      deliveredByName: context.userNames.get(delivery.deliveredById) ?? null,
      revertedAt: delivery.revertedAt?.toISOString() ?? null,
      items: delivery.items.map((item) => ({
        itemId: item.orderItemId,
        productName: names.get(item.orderItemId) ?? '',
        quantity: item.quantity,
      })),
    })),
    payments: row.payments.map((payment) => ({
      id: payment.id,
      amountMinor: String(payment.amountMinor),
      method: payment.method,
      paidAt: payment.paidAt.toISOString(),
      notes: payment.notes,
      transactionId: payment.transactionId,
      refundOfPaymentId: payment.refundOfPaymentId,
      refundableMinor: String(refundableOf(payment, row.payments)),
      refundVia: providerOf(payment),
      deletableUntil:
        !refunded.has(payment.id) && canStillDeletePayment(payment.createdAt, now)
          ? new Date(payment.createdAt.getTime() + PAYMENT_DELETION_WINDOW_MS).toISOString()
          : null,
    })),
    unappliedPayments: context.unapplied,
  };
}
