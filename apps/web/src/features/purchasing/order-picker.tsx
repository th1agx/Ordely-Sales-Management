import type { ProposalDto } from '@ordely/contracts';
import { CheckRow } from '@/components/ui/checkbox';

type Order = ProposalDto['orders'][number];

/** Pedidos com demanda livre, cada um com o que espera. */
export function OrderPicker({
  orders,
  excluded,
  onToggle,
}: {
  orders: readonly Order[];
  excluded: ReadonlySet<string>;
  onToggle: (orderId: string) => void;
}) {
  return (
    <ul className="row-list">
      {orders.map((order) => (
        <li key={order.orderId}>
          <CheckRow checked={!excluded.has(order.orderId)} onChange={() => onToggle(order.orderId)}>
            <span className="min-w-0">
              <span className="block font-semibold">
                {order.customerName} #{order.orderNumber}
              </span>
              <span className="block text-xs text-text-muted">
                {order.items.map((item) => `${item.pending}x ${item.productName}`).join(', ')}
              </span>
            </span>
          </CheckRow>
        </li>
      ))}
    </ul>
  );
}

export const toggled = (set: ReadonlySet<string>, value: string): Set<string> => {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
};
