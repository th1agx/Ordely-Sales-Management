'use client';

import type { OrderDto } from '@ordely/contracts';
import { useQuery } from '@tanstack/react-query';
import { PageSkeleton } from '@/components/ui/loading';
import { catalogApi } from '@/features/catalog/api';
import { customersApi } from '@/features/customers/api';
import { QueryState } from '@/features/settings/section';
import { ordersApi } from './api';
import type { DraftItem } from './form-values';
import { OrderForm, type OrderStart } from './order-form';

export interface NewOrderParams {
  customerId?: string | undefined;
  productId?: string | undefined;
  copyOf?: string | undefined;
}

/** Os itens de outro pedido como itens novos: sem o que já foi comprado ou entregue. */
export const copiedItems = (order: OrderDto): DraftItem[] =>
  order.items.map((item) => ({
    key: item.id,
    productId: item.productId,
    name: item.productName,
    sku: item.sku,
    quantity: item.quantity,
    unitPriceMinor: BigInt(item.unitPriceMinor),
    minimum: 1,
  }));

async function startOf({ customerId, productId, copyOf }: NewOrderParams): Promise<OrderStart> {
  if (copyOf) {
    const order = await ordersApi.get(copyOf);
    return {
      customer: order.customer,
      items: copiedItems(order),
      discountMinor: order.discountMinor,
      feeMinor: order.feeMinor,
      notes: order.notes ?? '',
    };
  }
  const start: OrderStart = {};
  if (customerId) {
    const { id, name, phone, whatsapp } = await customersApi.get(customerId);
    start.customer = { id, name, phone, whatsapp };
  }
  if (productId) {
    const product = await catalogApi.product(productId);
    start.items = [
      {
        key: product.id,
        productId: product.id,
        name: product.name,
        sku: product.sku,
        quantity: 1,
        unitPriceMinor: BigInt(product.suggestedPriceMinor ?? 0),
        minimum: 1,
      },
    ];
  }
  return start;
}

/** O pedido novo, já preenchido quando se parte de um cliente, produto ou pedido. */
export function NewOrderScreen(params: NewOrderParams) {
  const wanted = Boolean(params.customerId || params.productId || params.copyOf);
  const start = useQuery({
    queryKey: ['orders', 'start', params],
    queryFn: () => startOf(params),
    enabled: wanted,
    // Lido uma vez: o que a pessoa mudar na tela não é sobrescrito.
    staleTime: Infinity,
    gcTime: 0,
  });
  if (!wanted) return <OrderForm />;
  if (start.data) return <OrderForm start={start.data} />;
  return start.error ? (
    <QueryState error={start.error} onRetry={() => start.refetch()} />
  ) : (
    <PageSkeleton />
  );
}
