'use client';

import type { OrderDto, OrderItemDto, PaymentDto } from '@ordely/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader, Panel as Block } from '@/components/page-header';
import { Actions } from '@/components/ui/actions';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { KeyFigures } from '@/components/ui/key-figures';
import { PageSkeleton } from '@/components/ui/loading';
import { FinancialIndicator, FulfillmentIndicator } from '@/components/ui/status-indicator';
import { useToast } from '@/components/ui/toast';
import { useSession } from '@/features/session/session-gate';
import { QueryState } from '@/features/settings/section';
import { orderResultKey, resultsApi } from '@/features/results/api';
import { OrderResultSection } from '@/features/results/order-result';
import { profitFigure } from '@/features/results/profit';
import { formatDate, formatShortDate } from '@/lib/format';
import { orderKey, ordersApi } from './api';
import { Deliveries, ReleaseSheet } from './delivery';
import { balanceOf, isAdvance, paymentMethodLabels, withUsd } from './labels';
import { useOrderActions } from './order-actions';
import { RefundSheet } from './payment-sheets';
import { DollarRate, Usd, useUsd } from './usd';
import { OrderFromSite } from './order-external';
import { UnappliedPayments } from './order-unapplied';
import { OrderHistory } from './order-history';
import { OrderItems } from './order-items';
import { OrderCustomer } from './order-side';
import { OrderStages } from './order-stages';
import { Receipt } from './receipt';
import { RecordAddress, useCanonicalAddress } from '@/features/records/record-address';
import { recordPath } from '@/features/records/record-paths';

type Panel = { refund: PaymentDto } | { release: OrderItemDto } | null;

export function OrderScreen({ id }: { id: string }) {
  const order = useQuery({ queryKey: orderKey(id), queryFn: () => ordersApi.get(id) });
  useCanonicalAddress(order.data ? recordPath('order', order.data.number) : null);
  if (order.data) return <OrderView order={order.data} />;
  return order.error ? (
    <QueryState error={order.error} onRetry={() => order.refetch()} />
  ) : (
    <PageSkeleton />
  );
}

function OrderView({ order }: { order: OrderDto }) {
  const { organization, can } = useSession();
  const notify = useToast();
  const selling = can('sales.write');
  const delivering = can('delivery.write');
  // Liberar unidades e usar sobra mexem no estoque do pedido.
  const handlingStock = delivering || can('purchasing');
  const [panel, setPanel] = useState<Panel>(null);
  const ask = useConfirm();
  const close = () => setPanel(null);
  const {
    actions,
    sheets,
    amount,
    apply: applied,
  } = useOrderActions(order, [{ label: 'Imprimir recibo', onSelect: () => window.print() }]);
  const apply = (saved: OrderDto, message: string) => {
    applied(saved, message);
    close();
  };
  const remove = useMutation({
    mutationFn: (paymentId: string) => ordersApi.removePayment(order.id, paymentId),
    onSuccess: (saved) => apply(saved, 'Pagamento excluído.'),
    onError: (error) => notify(error.message, 'error'),
  });

  const useLeftovers = useMutation({
    mutationFn: () => ordersApi.useLeftovers(order.id),
    onSuccess: (saved) => apply(saved, 'Sobra usada neste pedido.'),
    onError: (error) => notify(error.message, 'error'),
  });
  const revert = useMutation({
    mutationFn: (deliveryId: string) => ordersApi.revertDelivery(order.id, deliveryId),
    onSuccess: (saved) => apply(saved, 'Entrega desfeita.'),
    onError: (error) => notify(error.message, 'error'),
  });

  const draft = order.lifecycle === 'draft';
  const cancelled = order.lifecycle === 'cancelled';
  const balance = balanceOf(order);
  const leftovers = order.items.reduce((sum, item) => sum + item.leftoverAvailable, 0);

  const result = useQuery({
    queryKey: orderResultKey(order.id, order.version),
    queryFn: () => resultsApi.order(order.id),
    enabled: can('cost.read'),
  });
  const costs = result.data;
  const profit = costs?.applies && can('profit.read') ? profitFigure(costs) : null;
  const usd = useUsd(order.currency);
  const paidShare =
    order.totalMinor === '0'
      ? 0
      : Number((BigInt(order.paidMinor) * 100n) / BigInt(order.totalMinor));

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={`Pedido #${order.number}`}
          back={{ href: '/pedidos', label: 'Pedidos' }}
          description={
            <>
              <Link href={`/clientes/${order.customer.id}`} className="text-accent-text">
                {order.customer.name}
              </Link>
              {order.expectedDate
                ? ` · previsão ${formatShortDate(new Date(`${order.expectedDate}T12:00:00Z`))}`
                : ''}
            </>
          }
          fullActions
          actions={<Actions actions={actions} />}
          meta={
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <FulfillmentIndicator status={order.fulfillmentStatus} />
              <FinancialIndicator status={order.financialStatus} />
            </span>
          }
        >
          <KeyFigures
            figures={[
              {
                label: draft ? 'No rascunho' : cancelled ? 'Cancelado' : 'A receber',
                value: amount(draft ? order.totalMinor : balance),
                note: usd(draft ? order.totalMinor : balance),
              },
              { label: 'Total', value: amount(order.totalMinor), note: usd(order.totalMinor) },
              {
                label: 'Pago',
                value: amount(order.paidMinor),
                note: [usd(order.paidMinor), `${paidShare}% do total`].filter(Boolean).join(' · '),
              },
              ...(profit
                ? [
                    {
                      label: `Lucro ${profit.kind}`,
                      value:
                        profit.minor === null
                          ? '–'
                          : `${profit.kind === 'estimado' ? '≈ ' : ''}${amount(profit.minor)}`,
                      note:
                        profit.minor === null
                          ? 'custo incompleto'
                          : [usd(profit.minor), 'já com as despesas'].filter(Boolean).join(' · '),
                    },
                  ]
                : []),
            ]}
          />
          {cancelled ? null : (
            <div className="glass pane">
              <OrderStages order={order} amount={(minor) => withUsd(amount(minor), usd(minor))} />
            </div>
          )}
          <DollarRate currency={order.currency} className="text-[12px] text-text-muted" />
        </PageHeader>
        <UnappliedPayments order={order} amount={amount} editable={selling} onResolved={apply} />
        <OrderFromSite order={order} amount={amount} />

        {leftovers > 0 && handlingStock ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md bg-accent-subtle px-4 py-3">
            <p>
              {leftovers === 1
                ? 'Há 1 unidade de sobra que serve a este pedido.'
                : `Há ${leftovers} unidades de sobra que servem a este pedido.`}
            </p>
            <Button disabled={useLeftovers.isPending} onClick={() => useLeftovers.mutate()}>
              Usar sobra
            </Button>
          </div>
        ) : null}

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:grid-rows-[auto_1fr]">
          <div className="flex min-w-0 flex-col gap-4">
            <OrderItems
              order={order}
              costs={costs}
              linkLists={can('purchasing')}
              handlingStock={handlingStock}
              onRelease={(item) => setPanel({ release: item })}
            />
            <Deliveries
              deliveries={order.deliveries}
              pending={revert.isPending}
              editable={delivering}
              onRevert={async (deliveryId) => {
                const sure = await ask({
                  title: 'Desfazer esta entrega?',
                  text: 'As unidades voltam a ficar prontas para entregar.',
                  confirm: 'Desfazer entrega',
                });
                if (sure) revert.mutate(deliveryId);
              }}
            />
            {order.notes ? (
              <Block title="Observações">
                <p className="whitespace-pre-wrap">{order.notes}</p>
              </Block>
            ) : null}
            {order.cancellationReason ? (
              <Block title="Motivo do cancelamento">
                <p>{order.cancellationReason}</p>
              </Block>
            ) : null}
          </div>

          <div className="flex min-w-0 flex-col gap-4 xl:col-start-2 xl:row-span-2 xl:row-start-1">
            <Block title="Pagamentos">
              {order.discountMinor !== '0' || order.feeMinor !== '0' ? (
                <dl className="space-y-1 border-b border-border pb-2 text-[13px]">
                  <Line
                    label="Subtotal"
                    value={withUsd(amount(order.subtotalMinor), usd(order.subtotalMinor))}
                  />
                  {order.discountMinor !== '0' ? (
                    <Line
                      label="Desconto"
                      value={`− ${withUsd(amount(order.discountMinor), usd(order.discountMinor))}`}
                    />
                  ) : null}
                  {order.feeMinor !== '0' ? (
                    <Line
                      label="Taxa"
                      value={withUsd(amount(order.feeMinor), usd(order.feeMinor))}
                    />
                  ) : null}
                </dl>
              ) : null}
              {order.payments.length > 0 ? (
                <ul className="row-list text-[13px]">
                  {order.payments.map((payment) => (
                    <PaymentRow
                      key={payment.id}
                      payment={payment}
                      advance={isAdvance(payment, order.deliveries)}
                      editable={selling}
                      amount={amount}
                      currency={order.currency}
                      onRefund={() => setPanel({ refund: payment })}
                      onDelete={async () => {
                        const sure = await ask({
                          title: 'Excluir este pagamento?',
                          text: 'Use só para um pagamento digitado por engano.',
                          confirm: 'Excluir pagamento',
                        });
                        if (sure) remove.mutate(payment.id);
                      }}
                    />
                  ))}
                </ul>
              ) : (
                <p className="py-1 text-[13px] text-text-muted">Nenhum pagamento registrado.</p>
              )}
            </Block>
            {can('cost.read') ? <OrderResultSection order={order} /> : null}
            <OrderCustomer order={order} />
          </div>

          <OrderHistory order={order} editable={selling} className="xl:col-start-1" />
        </div>
      </div>
      <Receipt order={order} store={organization} amount={amount} />
      {sheets}
      {panel && typeof panel === 'object' && 'refund' in panel ? (
        <RefundSheet order={order} payment={panel.refund} onClose={close} onSaved={apply} />
      ) : null}
      {panel && typeof panel === 'object' && 'release' in panel ? (
        <ReleaseSheet order={order} item={panel.release} onClose={close} onSaved={apply} />
      ) : null}
    </>
  );
}

function PaymentRow({
  payment,
  advance,
  editable,
  amount,
  currency,
  onRefund,
  onDelete,
}: {
  currency: string;
  payment: PaymentDto;
  advance: boolean;
  editable: boolean;
  amount: (minor: string) => string;
  onRefund: () => void;
  onDelete: () => void;
}) {
  // O prazo é conferido de novo pelo servidor.
  const [openedAt] = useState(() => Date.now());
  const deletable =
    payment.deletableUntil !== null && Date.parse(payment.deletableUntil) > openedAt;
  const refund = payment.refundOfPaymentId !== null;
  return (
    <li className="py-2">
      <div className="flex justify-between gap-3">
        <span>
          {refund ? 'Estorno' : advance ? 'Adiantamento' : 'Pagamento'}
          <span className="block text-xs text-text-muted">
            {paymentMethodLabels[payment.method]} ·{' '}
            {formatDate(new Date(payment.paidAt), new Date())}
            {payment.notes ? ` · ${payment.notes}` : ''}
          </span>
          {payment.transactionId ? (
            <span className="block text-xs text-text-muted">
              Transação{' '}
              <span className="select-all break-all font-mono text-text">
                {payment.transactionId}
              </span>
            </span>
          ) : null}
        </span>
        <span className={`font-mono text-xs ${refund ? 'text-danger' : ''}`}>
          {amount(payment.amountMinor)}
          <Usd
            minor={payment.amountMinor}
            currency={currency}
            className="block text-right text-text-muted"
          />
        </span>
      </div>
      {editable && (deletable || payment.refundableMinor !== '0') ? (
        <div className="mt-1 flex justify-end gap-1">
          {payment.refundableMinor !== '0' ? (
            <Button size="sm" onClick={onRefund}>
              {payment.refundVia ? 'Devolver ao cliente' : 'Estornar'}
            </Button>
          ) : null}
          {deletable ? (
            <Button size="sm" variant="danger" onClick={onDelete}>
              Excluir
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-text-muted">{label}</dt>
      <dd className="font-mono text-xs">{value}</dd>
    </div>
  );
}

/** A ficha pelo endereço: o número na loja ou o id dos links antigos. */
export function OrderPage({ param }: { param: string }) {
  return (
    <RecordAddress kind="order" param={param}>
      {(id) => <OrderScreen key={id} id={id} />}
    </RecordAddress>
  );
}
