import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { Panel } from '@/components/page-header';
import { buttonClass } from '@/components/ui/button';
import { PhotoStack } from '@/components/ui/product-photo';
import { ordersApi } from '@/features/orders/api';
import { amountIn } from '@/features/orders/labels';
import { nextStep } from '@/features/orders/next-step';
import { OrderState, Track } from '@/features/orders/order-rows';
import { formatShortDate } from '@/lib/format';

const SHOWN = 6;

/** Os últimos pedidos, com a foto do produto, a situação e o valor (DESIGN §9). */
export function RecentOrders() {
  const [now] = useState(() => new Date());
  const orders = useQuery({
    queryKey: ['orders', 'list', 'recent'],
    queryFn: () => ordersApi.list({ limit: SHOWN }),
  });
  if (!orders.data?.items.length) return null;
  return (
    <Panel
      title="Pedidos recentes"
      fill
      action={
        <Link href="/pedidos" className={buttonClass('ghost', 'sm', '-mr-2')}>
          Ver todos
        </Link>
      }
    >
      <ul className="row-list flex-1 *:flex *:max-h-24 *:flex-1 *:flex-col *:justify-center">
        {orders.data.items.map((order) => (
          <li key={order.id}>
            <Link
              href={`/pedidos/${order.number}`}
              className="flex min-h-16 items-center gap-3 py-2 hover:text-accent-text"
            >
              <PhotoStack products={order.preview} max={1} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{order.customer.name}</span>
                <span className="block truncate text-xs text-text-muted">
                  #{order.number} · {formatShortDate(new Date(order.createdAt))}
                </span>
              </span>
              <span className="w-40 shrink-0 max-sm:hidden">
                <OrderState order={order} step={nextStep(order, now)} />
                <Track order={order} className="mt-1.5 max-w-32" />
              </span>
              <span className="w-28 shrink-0 whitespace-nowrap text-right font-semibold">
                {amountIn(order.currency)(order.totalMinor)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
