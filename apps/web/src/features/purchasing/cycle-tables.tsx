import type { CycleDto } from '@ordely/contracts';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Pagination, useClientPages } from '@/components/ui/pagination';
import { amountIn } from '@/features/orders/labels';
import { formatShortDate } from '@/lib/format';

const PAGE = 20;
const head = 'px-2 py-2 text-right font-medium';

/** Os pedidos que a lista atende e quanto de cada um já foi comprado. */
export function CycleOrders({
  orders,
  amount,
}: {
  orders: CycleDto['orders'];
  amount: (minor: string) => string;
}) {
  const rows = orders.map((order) => ({ ...order, id: order.orderId }));
  const { visible, pagination } = useClientPages(rows, PAGE);
  if (orders.length === 0) {
    return <p className="py-4 text-text-muted">Nenhum pedido nesta lista.</p>;
  }
  return (
    <>
      <table className="rows w-full text-right text-[13px]">
        <caption className="sr-only">Pedidos na lista</caption>
        <thead>
          <tr className="border-b border-border text-xs text-text-muted">
            <th scope="col" className="py-2 text-left font-medium">
              Pedido
            </th>
            <th scope="col" className={head}>
              Comprado
            </th>
            <th scope="col" className={`hidden sm:table-cell ${head}`}>
              Total
            </th>
            <th scope="col" className="py-2 pl-2 font-medium">
              A receber
            </th>
          </tr>
        </thead>
        <tbody>
          {visible.map((order) => (
            <tr key={order.orderId} className="h-12">
              <th scope="row" className="w-full max-w-0 text-left font-normal">
                <Link
                  href={`/pedidos/${order.orderNumber}`}
                  className="block truncate text-accent-text"
                >
                  #{order.orderNumber} {order.customerName}
                </Link>
              </th>
              <td className="whitespace-nowrap px-2 font-mono">
                {order.allocated} de {order.units}
              </td>
              <td className="hidden whitespace-nowrap px-2 font-mono sm:table-cell">
                {amount(order.totalMinor)}
              </td>
              <td className="whitespace-nowrap pl-2 font-mono">
                {order.balanceMinor === '0' ? (
                  <span className="text-text-muted">pago</span>
                ) : (
                  amount(order.balanceMinor)
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pagination label="pedidos na lista" {...pagination} />
    </>
  );
}

/** Todas as compras da lista, da mais recente à mais antiga. */
export function CyclePurchases({
  cycle,
  amount,
  onFix,
}: {
  cycle: CycleDto;
  amount: (minor: string) => string;
  /** Ausente numa lista fechada, que não muda mais. */
  onFix: ((productId: string, purchaseId: string) => void) | undefined;
}) {
  const rows = cycle.rows
    .flatMap((row) =>
      row.purchases.map((purchase) => ({
        ...purchase,
        productId: row.productId,
        name: row.name,
      })),
    )
    .sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt) || a.name.localeCompare(b.name));
  const { visible, pagination } = useClientPages(rows, PAGE);
  if (rows.length === 0) {
    return <p className="py-4 text-text-muted">Nenhuma compra registrada nesta lista.</p>;
  }
  return (
    <>
      <table className="rows w-full text-right text-[13px]">
        <caption className="sr-only">Compras feitas</caption>
        <thead>
          <tr className="border-b border-border text-xs text-text-muted">
            <th scope="col" className="py-2 text-left font-medium">
              Compra
            </th>
            <th scope="col" className={head}>
              Unid.
            </th>
            <th scope="col" className={`hidden md:table-cell ${head}`}>
              Custo un.
            </th>
            <th scope="col" className={head}>
              Total
            </th>
            {onFix ? (
              <th scope="col" className="py-2">
                <span className="sr-only">Ação</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {visible.map((purchase) => (
            <tr key={purchase.id}>
              <th scope="row" className="w-full max-w-0 py-2.5 text-left font-normal">
                <span className="block wrap-break-word font-semibold md:truncate">
                  {purchase.name}
                </span>
                <span className="text-xs text-text-muted">
                  {formatShortDate(new Date(purchase.purchasedAt))} · taxa{' '}
                  {purchase.exchangeRate.replace('.', ',')}
                </span>
              </th>
              <td className="px-2 font-mono">{purchase.quantity}</td>
              <td className="hidden whitespace-nowrap px-2 font-mono md:table-cell">
                {amountIn(purchase.unitCost.currency)(purchase.unitCost.amountMinor)}
              </td>
              <td className="whitespace-nowrap px-2 font-mono">{amount(purchase.costMinor)}</td>
              {onFix ? (
                <td className="py-1">
                  <Button
                    size="sm"
                    aria-label={`Corrigir a compra de ${purchase.name}`}
                    onClick={() => onFix(purchase.productId, purchase.id)}
                  >
                    Corrigir
                  </Button>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
      <Pagination label="compras da lista" {...pagination} />
    </>
  );
}
