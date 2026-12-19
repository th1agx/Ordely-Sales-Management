import type { OrderSummaryDto } from '@ordely/contracts';
import Link from 'next/link';
import type { MouseEvent } from 'react';
import { buttonClass } from '@/components/ui/button';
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

/** A situação em uma frase, com a cor que ela pede. */
function stateOf(order: OrderSummaryDto, step: { warn?: boolean }) {
  if (order.lifecycle === 'cancelled') return { text: 'Cancelado', tone: 'text-text-muted' };
  if (order.lifecycle === 'draft') return { text: 'Rascunho', tone: 'text-text-muted' };
  if (order.allocatedUnits > order.deliveredUnits)
    return { text: 'Pronto para entrega', tone: 'text-accent-text' };
  if (order.units > order.allocatedUnits) return { text: 'Aguardando compra', tone: 'text-text' };
  return step.warn
    ? { text: 'Entregue, sem pagar', tone: 'text-danger' }
    : { text: 'Concluído', tone: 'text-text-muted' };
}

/** A situação em texto, sem etiqueta: quem a desenha é o andamento (`Track`) ao lado. */
export function OrderState({ order, step }: { order: OrderSummaryDto; step: { warn?: boolean } }) {
  const { text, tone } = stateOf(order, step);
  return (
    <span className={`block max-w-full truncate text-[13px] font-medium ${tone}`}>{text}</span>
  );
}

/**
 * O pedido em quatro trechos (pedido, compra, entrega, pagamento), cada um cheio na medida do que
 * andou. Só desenho: o texto ao lado diz o mesmo.
 */
export function Track({ order, className = '' }: { order: OrderSummaryDto; className?: string }) {
  if (order.lifecycle === 'cancelled') return null;
  const confirmed = order.lifecycle === 'confirmed';
  const total = Number(order.totalMinor);
  const share = (done: number, of: number) =>
    confirmed && of > 0 ? Math.min(1, Math.max(0, done / of)) : 0;
  const parts = [
    confirmed ? 1 : 0,
    share(order.allocatedUnits, order.units),
    share(order.deliveredUnits, order.units),
    share(Number(order.paidMinor), total),
  ];
  return (
    <span aria-hidden className={`grid grid-cols-4 gap-0.5 ${className}`}>
      {parts.map((done, index) => (
        <span key={index} className="h-1 overflow-hidden rounded-full bg-border-strong">
          <span
            className={`block h-full ${done === 1 ? 'bg-success' : 'bg-accent'}`}
            style={{ width: `${done * 100}%` }}
          />
        </span>
      ))}
    </span>
  );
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
    <div className="@container mt-2">
      <ul aria-label="Pedidos" className="glass row-list cards md:hidden">
        {rows.map(({ order, step, total, owed, due, active }) => (
          <li key={order.id}>
            <button
              type="button"
              aria-current={active ? 'true' : undefined}
              onClick={() => onOpen(order)}
              className="grid w-full grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-x-3 py-3 text-left"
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
                <Track order={order} className="mt-1.5 max-w-32" />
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

      <table className="glass rows cards hidden w-full table-fixed text-left text-[13px] md:table">
        <caption className="sr-only">Pedidos</caption>
        <colgroup>
          <col />
          <col className="w-56" />
          <col className="w-36" />
          <col className="w-24" />
        </colgroup>
        {/* Cada célula se explica sozinha: o cabeçalho fica só para o leitor de tela. */}
        <thead className="sr-only">
          <tr>
            <th scope="col">Cliente e itens</th>
            <th scope="col">Situação</th>
            <th scope="col">Total</th>
            <th scope="col">Abrir</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ order, step, total, owed, due, active }) => {
            return (
              <tr
                key={order.id}
                onClick={() => onOpen(order)}
                data-active={active || undefined}
                className="cursor-pointer"
              >
                <td className="py-3 pr-3">
                  <span className="flex min-w-0 items-center gap-3.5">
                    <PhotoStack products={order.preview} max={1} />
                    <span className="min-w-0">
                      {/* O botão leva o teclado até a linha; o clique na linha faz o mesmo. */}
                      <button
                        type="button"
                        aria-current={active ? 'true' : undefined}
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpen(order);
                        }}
                        className="block max-w-full truncate text-left text-[15px] font-semibold"
                      >
                        {order.customer.name}
                        <span className="sr-only">, pedido {order.number}</span>
                      </button>
                      <span className="block truncate text-xs text-text-muted">
                        #{order.number} · {formatShortDate(new Date(order.createdAt))} ·{' '}
                        {itemsText(order)}
                      </span>
                    </span>
                  </span>
                </td>
                <td className="px-3 py-3">
                  <Track order={order} className="mb-1.5 max-w-48" />
                  <OrderState order={order} step={step} />
                  <span className="block truncate text-xs text-text-muted">{step.note}</span>
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right font-mono">
                  <span className="block text-[15px] font-semibold">{total}</span>
                  <Usd minor={order.totalMinor} currency={order.currency} />
                  <span
                    className={`block text-xs ${step.warn ? 'text-warning' : due ? '' : 'text-text-muted'}`}
                  >
                    {due ? `falta ${owed}` : owed}
                  </span>
                </td>
                <td className="py-3 pl-3 text-right">
                  <Link
                    href={`/pedidos/${order.number}`}
                    onClick={(event: MouseEvent) => event.stopPropagation()}
                    className={buttonClass('secondary', 'sm')}
                  >
                    Abrir
                    <span className="sr-only"> pedido {order.number}</span>
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
