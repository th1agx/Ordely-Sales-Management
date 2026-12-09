'use client';

import type { OrderDto } from '@ordely/contracts';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Actions } from '@/components/ui/actions';
import { Button, buttonClass } from '@/components/ui/button';
import { FinancialIndicator, FulfillmentIndicator } from '@/components/ui/status-indicator';
import { ProductPhoto } from '@/components/ui/product-photo';
import { ListSkeleton } from '@/components/ui/record-list';
import { orderResultKey, resultsApi } from '@/features/results/api';
import { profitFigure } from '@/features/results/profit';
import { useSession } from '@/features/session/session-gate';
import { QueryState } from '@/features/settings/section';
import { formatDate, formatPhone, formatShortDate } from '@/lib/format';
import { orderKey, ordersApi } from './api';
import { describeEvent } from './history';
import { balanceOf, paymentMethodLabels, withUsd } from './labels';
import { useOrderActions } from './order-actions';
import { OrderFromSite } from './order-external';
import { OrderStages } from './order-stages';
import { nextStep } from './next-step';
import { DollarRate, Usd, useUsd } from './usd';

const EVENTS = 4;

/** O pedido escolhido, ao lado da lista nas telas largas. */
export function OrderRail({ id, onClose }: { id: string; onClose: () => void }) {
  const order = useQuery({ queryKey: orderKey(id), queryFn: () => ordersApi.get(id) });
  return (
    <aside
      aria-label="Pedido selecionado"
      // Um filete separa o trilho da lista, como as seções das fichas: sem cartão (DESIGN §1).
      className="sticky top-4 max-h-[calc(100dvh-2rem)] overflow-y-auto border-l border-border pl-6"
    >
      {order.data ? (
        <Rail key={id} order={order.data} onClose={onClose} />
      ) : order.error ? (
        <QueryState error={order.error} onRetry={() => order.refetch()} />
      ) : (
        <ListSkeleton />
      )}
    </aside>
  );
}

function Rail({ order, onClose }: { order: OrderDto; onClose: () => void }) {
  const { can } = useSession();
  const { actions, sheets, amount } = useOrderActions(order);
  const result = useQuery({
    queryKey: orderResultKey(order.id, order.version),
    queryFn: () => resultsApi.order(order.id),
    enabled: can('profit.read'),
  });
  const history = useQuery({
    queryKey: ['orders', 'history', order.id, order.version],
    queryFn: () => ordersApi.history(order.id),
  });
  const usd = useUsd(order.currency);
  const money = (minor: string | bigint) => withUsd(amount(minor), usd(minor));
  const balance = balanceOf(order);
  const draft = order.lifecycle === 'draft';
  const cancelled = order.lifecycle === 'cancelled';
  const profit = result.data?.applies ? profitFigure(result.data) : null;
  const phone = order.customer.whatsapp ?? order.customer.phone;
  const step = nextStep(
    {
      ...order,
      units: order.items.reduce((sum, item) => sum + item.quantity, 0),
      allocatedUnits: order.items.reduce((sum, item) => sum + item.allocatedQuantity, 0),
      deliveredUnits: order.items.reduce((sum, item) => sum + item.deliveredQuantity, 0),
    },
    new Date(),
  );

  return (
    <>
      <div className="flex items-center gap-2 text-[13px] text-text-muted">
        {/* O mesmo título da ficha, que ele abre. */}
        <h2 className="font-semibold text-accent-text">
          <Link href={`/pedidos/${order.number}`} className="hover:underline">
            Pedido #{order.number}
          </Link>
        </h2>
        <span className="min-w-0 flex-1 truncate">
          · {formatShortDate(new Date(order.createdAt))}
          {order.expectedDate
            ? ` · previsto ${formatShortDate(new Date(`${order.expectedDate}T12:00:00Z`))}`
            : null}
        </span>
        <Button variant="ghost" size="icon" aria-label="Fechar o pedido" onClick={onClose}>
          <X size={18} aria-hidden />
        </Button>
      </div>
      <p className="truncate text-[21px] font-semibold leading-7 tracking-[-0.02em]">
        {order.customer.name}
      </p>
      <p className="mb-4 truncate text-[13px] text-text-muted">
        {[
          money(order.totalMinor),
          order.items.length === 1 ? '1 item' : `${order.items.length} itens`,
          phone ? formatPhone(phone) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <p className="mb-3 flex flex-wrap items-center gap-2">
        <FulfillmentIndicator status={order.fulfillmentStatus} />
        <FinancialIndicator status={order.financialStatus} />
      </p>
      <Actions actions={actions} />
      <Link
        href={`/pedidos/${order.number}`}
        className={buttonClass('ghost', 'md', 'mt-2 w-full border border-border')}
      >
        Abrir pedido completo
      </Link>

      {cancelled ? null : (
        <div className="mt-5">
          <OrderStages order={order} amount={money} compact />
        </div>
      )}

      <dl className="mt-4 grid grid-cols-2 border-y border-border">
        <div className="border-r border-border py-3 pr-3">
          <dt className="text-xs text-text-muted">Próximo passo</dt>
          <dd className={`mt-0.5 font-semibold ${step.warn ? 'text-warning' : ''}`}>
            {step.title}
          </dd>
          <dd className="text-xs text-text-muted">{step.note}</dd>
        </div>
        <div className="py-3 pl-4">
          <dt className="text-xs text-text-muted">{draft ? 'No rascunho' : 'Falta receber'}</dt>
          <dd className="mt-0.5 font-semibold tabular-nums">
            {amount(draft ? order.totalMinor : balance)}
            <Usd minor={draft ? order.totalMinor : balance} currency={order.currency} />
          </dd>
          <dd className="text-xs text-text-muted">
            {draft
              ? 'ainda não deve'
              : cancelled
                ? 'pedido cancelado'
                : `pago ${money(order.paidMinor)}`}
          </dd>
        </div>
      </dl>
      <DollarRate currency={order.currency} className="mt-2 text-xs text-text-muted" />

      <div className="mt-4">
        <OrderFromSite order={order} amount={amount} />
      </div>

      <Block title="Itens">
        <ul>
          {order.items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 py-2">
              <ProductPhoto
                product={{
                  productId: item.productId,
                  name: item.productName,
                  photoVersion: item.photoVersion,
                }}
                size="md"
              />
              <span className="min-w-0 flex-1">
                <Link
                  href={`/produtos/${item.productId}`}
                  className="line-clamp-2 font-semibold leading-5 hover:text-accent-text"
                >
                  {item.productName}
                </Link>
                <span className="block text-xs text-text-muted">
                  {item.quantity} × {money(item.unitPriceMinor)}
                  {order.lifecycle === 'confirmed'
                    ? ` · ${item.allocatedQuantity} de ${item.quantity} comprado`
                    : ''}
                </span>
              </span>
              <span className="shrink-0 text-[13px] tabular-nums">
                {amount(item.subtotalMinor)}
                <Usd minor={item.subtotalMinor} currency={order.currency} />
              </span>
            </li>
          ))}
        </ul>
      </Block>

      {order.payments.length > 0 || (profit && profit.minor !== null) ? (
        <Block title="Pagamentos">
          <dl className="text-[13px]">
            {order.payments.slice(-3).map((payment) => (
              <Line
                key={payment.id}
                label={`${payment.refundOfPaymentId ? 'Estorno' : 'Pagamento'} · ${paymentMethodLabels[payment.method]} · ${formatShortDate(new Date(payment.paidAt))}`}
                value={money(payment.amountMinor)}
              />
            ))}
            {profit && profit.minor !== null ? (
              <Line
                label={`Lucro ${profit.kind}`}
                value={`${profit.kind === 'estimado' ? '≈ ' : ''}${money(profit.minor)}`}
                strong
              />
            ) : null}
          </dl>
        </Block>
      ) : null}

      {history.data ? (
        <Block title="Histórico">
          <ol className="text-[13px]">
            {[...history.data]
              .reverse()
              .slice(0, EVENTS)
              .map((event) => (
                <li key={event.id} className="flex gap-3 py-1.5">
                  <span className="w-14 shrink-0 text-text-muted">
                    {formatDate(new Date(event.occurredAt), new Date())}
                  </span>
                  <span className="min-w-0 break-words">
                    {describeEvent(event, order.currency)}
                  </span>
                </li>
              ))}
          </ol>
        </Block>
      ) : null}
      {sheets}
    </>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-4 border-t border-border pt-1">
      <h3 className="flex min-h-10 items-center text-[13px] font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 py-1 ${strong ? 'font-semibold' : ''}`}>
      <dt className={strong ? '' : 'text-text-muted'}>{label}</dt>
      <dd className="shrink-0 tabular-nums">{value}</dd>
    </div>
  );
}
