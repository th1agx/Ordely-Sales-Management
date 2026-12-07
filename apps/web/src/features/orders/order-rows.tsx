import type { OrderSummaryDto } from '@ordely/contracts';
import { PhotoStack } from '@/components/ui/product-photo';
import { formatShortDate } from '@/lib/format';
import { amountIn, balanceOf } from './labels';
import { itemsText, nextStep } from './next-step';
import { Usd } from './usd';

/** O saldo em palavras: quanto falta ou, sem saldo, em que pé o pedido está. */
function owed(order: OrderSummaryDto, amount: (minor: bigint) => string) {
  const balance = balanceOf(order);
  if (balance > 0n) return amount(balance);
  return order.lifecycle === 'confirmed'
    ? 'pago'
    : order.lifecycle === 'draft'
      ? 'rascunho'
      : 'cancelado';
}

/**
 * Uma linha por pedido: o número, quem pediu e o quê, o que fazer em seguida, quanto falta e o
 * total (DESIGN §6). Tudo em texto: âmbar só no dinheiro parado (next-step.ts). Tabela nas telas
 * largas, lista de duas linhas no celular; a linha inteira abre o pedido.
 */
export function OrderRows({
  orders,
  selected,
  onOpen,
}: {
  orders: OrderSummaryDto[];
  /** O pedido aberto ao lado. */
  selected: string | null;
  onOpen: (order: OrderSummaryDto) => void;
}) {
  const now = new Date();
  const rows = orders.map((order) => {
    const money = amountIn(order.currency);
    return {
      order,
      step: nextStep(order, now),
      total: money(order.totalMinor),
      owed: owed(order, (minor) => money(String(minor))),
      due: balanceOf(order) > 0n,
      active: order.id === selected,
    };
  });

  return (
    <div className="@container mt-1">
      <ul aria-label="Pedidos" className="divide-y divide-border border-b border-border md:hidden">
        {rows.map(({ order, step, total, owed, due, active }) => (
          <li key={order.id}>
            <button
              type="button"
              aria-current={active ? 'true' : undefined}
              onClick={() => onOpen(order)}
              className="grid w-full grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-x-3 px-2 py-2.5 text-left active:bg-surface-subtle"
            >
              <PhotoStack products={order.preview} max={1} />
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold">
                  {order.customer.name}{' '}
                  <span className="text-[12.5px] font-medium text-text-muted">#{order.number}</span>
                </span>
                <span
                  className={`block truncate text-xs ${step.warn ? 'text-warning' : 'text-text-muted'}`}
                >
                  {step.title}
                </span>
              </span>
              <span className="text-right">
                <span className="block whitespace-nowrap text-[14px] font-semibold">{total}</span>
                <Usd minor={order.totalMinor} currency={order.currency} />
                <span
                  className={`block whitespace-nowrap text-xs ${step.warn ? 'text-warning' : due ? '' : 'text-text-muted'}`}
                >
                  {due ? `falta ${owed}` : owed}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <table className="hidden w-full table-fixed text-left text-[13px] md:table">
        <caption className="sr-only">Pedidos</caption>
        <colgroup>
          <col className="w-24" />
          <col />
          <col className="w-44" />
          <col className="hidden w-32 @3xl:table-column" />
          <col className="w-28" />
        </colgroup>
        <thead>
          <tr className="border-b border-border text-xs text-text-muted">
            <th scope="col" className="py-2 pr-3 pl-4 font-medium">
              Pedido
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Cliente e itens
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Próximo passo
            </th>
            <th scope="col" className="hidden px-3 py-2 font-medium @3xl:table-cell">
              Falta receber
            </th>
            <th scope="col" className="py-2 pr-4 pl-3 text-right font-medium">
              Total
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border border-b border-border">
          {rows.map(({ order, step, total, owed, due, active }) => (
            <tr
              key={order.id}
              onClick={() => onOpen(order)}
              className={`cursor-pointer ${active ? 'bg-accent-subtle' : 'hover:bg-surface-subtle'}`}
            >
              <td className="py-2.5 pr-3 pl-4">
                <span className="block font-semibold text-accent-text">#{order.number}</span>
                <span className="block text-xs text-text-muted">
                  {formatShortDate(new Date(order.createdAt))}
                </span>
              </td>
              <td className="px-3 py-2">
                <span className="flex min-w-0 items-center gap-3">
                  <PhotoStack products={order.preview} size="sm" max={2} />
                  <span className="min-w-0">
                    {/* O botão leva o teclado até a linha; o clique na linha faz o mesmo. */}
                    <button
                      type="button"
                      aria-current={active ? 'true' : undefined}
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpen(order);
                      }}
                      className="block max-w-full truncate text-left font-semibold"
                    >
                      {order.customer.name}
                      <span className="sr-only">, pedido {order.number}</span>
                    </button>
                    <span className="block truncate text-xs text-text-muted">
                      {itemsText(order)}
                    </span>
                  </span>
                </span>
              </td>
              <td className="px-3 py-2">
                <span className={`block truncate font-medium ${step.warn ? 'text-warning' : ''}`}>
                  {step.title}
                </span>
                <span className="block truncate text-xs text-text-muted">{step.note}</span>
              </td>
              <td
                className={`hidden whitespace-nowrap px-3 py-2 font-mono @3xl:table-cell ${
                  step.warn ? 'text-warning' : due ? '' : 'text-text-muted'
                }`}
              >
                {owed}
                {due ? <Usd minor={balanceOf(order)} currency={order.currency} /> : null}
              </td>
              <td className="whitespace-nowrap py-2 pr-4 pl-3 text-right font-mono font-medium">
                {total}
                <Usd minor={order.totalMinor} currency={order.currency} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
