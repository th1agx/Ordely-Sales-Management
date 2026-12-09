'use client';

import type { CustomerActivityDto, CustomerDto, OrderSummaryDto } from '@ordely/contracts';
import { formatDocument } from '@ordely/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader, Panel } from '@/components/page-header';
import { Actions } from '@/components/ui/actions';
import { buttonClass } from '@/components/ui/button';
import { Facts, KeyFigures } from '@/components/ui/key-figures';
import { Pagination, useClientPages } from '@/components/ui/pagination';
import { PhotoStack } from '@/components/ui/product-photo';
import { PageSkeleton } from '@/components/ui/loading';
import { FulfillmentIndicator } from '@/components/ui/status-indicator';
import { useConfirm } from '@/components/ui/confirm';
import { useToast } from '@/components/ui/toast';
import { ordersApi } from '@/features/orders/api';
import { Track } from '@/features/orders/order-rows';
import { amountIn, balanceOf, paymentMethodLabels } from '@/features/orders/labels';
import { balanceText, whatsappUrl } from '@/features/orders/share';
import { ShareSheet } from '@/features/orders/share-sheet';
import { useSession } from '@/features/session/session-gate';
import { QueryState } from '@/features/settings/section';
import { formatPhone, formatShortDate } from '@/lib/format';
import { customersApi } from './api';
import { CustomerForm } from './customer-form';
import { ReceiptSheet } from './receipt-sheet';
import { RecordAddress, useCanonicalAddress } from '@/features/records/record-address';
import { recordPath } from '@/features/records/record-paths';

const ORDERS_PAGE = 10;
const day = (date: string) => formatShortDate(new Date(`${date}T12:00:00Z`));

/** A ficha do cliente: o que deve, o que comprou, o que pagou e como falar com a pessoa. */
export function CustomerScreen({ id }: { id: string }) {
  const customer = useQuery({
    queryKey: ['customers', 'one', id],
    queryFn: () => customersApi.get(id),
  });
  useCanonicalAddress(customer.data ? recordPath('customer', customer.data.number) : null);
  if (customer.data) return <CustomerView customer={customer.data} />;
  return customer.error ? (
    <QueryState error={customer.error} onRetry={() => customer.refetch()} />
  ) : (
    <PageSkeleton />
  );
}

function CustomerView({ customer }: { customer: CustomerDto }) {
  const { organization, can } = useSession();
  const selling = can('sales.write');
  const amount = amountIn(organization.baseCurrency);
  const queryClient = useQueryClient();
  const notify = useToast();
  const [editing, setEditing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [receiving, setReceiving] = useState(false);
  // Começam por "orders" para serem relidos quando um pedido ou pagamento muda.
  const overview = useQuery({
    queryKey: ['orders', 'overview', customer.id],
    queryFn: () => ordersApi.overview(customer.id),
  });
  const activity = useQuery({
    queryKey: ['orders', 'customer-activity', customer.id],
    queryFn: () => customersApi.activity(customer.id),
    staleTime: 0,
  });
  const orders = useQuery({
    queryKey: ['orders', 'of-customer', customer.id],
    queryFn: () => ordersApi.list({ customerId: customer.id, filter: 'all', limit: 100 }),
  });
  const open = useQuery({
    queryKey: ['orders', 'open', customer.id],
    queryFn: () => ordersApi.list({ customerId: customer.id, filter: 'with_balance', limit: 100 }),
  });
  const archive = useMutation({
    mutationFn: () => customersApi.update(customer.id, { archived: !customer.archived }),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      notify(saved.archived ? 'Cliente arquivado.' : 'Cliente restaurado.');
    },
    onError: (error) => notify(error.message, 'error'),
  });

  const ask = useConfirm();
  const anonymize = useMutation({
    mutationFn: () => customersApi.anonymize(customer.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      await queryClient.invalidateQueries({ queryKey: ['orders'] });
      notify('Dados pessoais apagados.');
    },
    onError: (error) => notify(error.message, 'error'),
  });

  const phone = customer.whatsapp ?? customer.phone;
  const balance = overview.data?.receivableMinor ?? null;
  const purchased = overview.data?.purchasedMinor ?? null;
  const owes = balance !== null && balance !== '0';
  const history = activity.data;
  const ticket =
    purchased && history && history.orders > 0
      ? amount(BigInt(purchased) / BigInt(history.orders))
      : '–';

  // Só o que está preenchido: uma coluna de traços não informa nada.
  const contact = (
    [
      ['CPF ou CNPJ', customer.document && formatDocument(customer.document)],
      ['WhatsApp', customer.whatsapp && formatPhone(customer.whatsapp)],
      ['Telefone', customer.phone && formatPhone(customer.phone)],
      ['E-mail', customer.email],
      ['Endereço', customer.address],
      ['Observações', customer.notes],
    ] as const
  ).flatMap(([label, value]): [string, string][] => (value ? [[label, value]] : []));

  return (
    <>
      <PageHeader
        title={customer.name}
        back={{ href: '/clientes', label: 'Clientes' }}
        description={
          customer.anonymized
            ? 'Dados pessoais apagados'
            : customer.archived
              ? 'Arquivado'
              : phone
                ? formatPhone(phone)
                : undefined
        }
        fullActions
        actions={
          <Actions
            actions={[
              // Cliente arquivado não recebe pedido novo (a API recusa): restaurar vem antes.
              selling &&
                !customer.archived && {
                  label: 'Novo pedido',
                  primary: true,
                  href: `/pedidos/novo?cliente=${customer.id}`,
                },
              // Um valor só pode pagar vários pedidos: a folha reparte entre eles.
              selling &&
                owes && {
                  label: 'Receber',
                  disabled: !open.data,
                  onSelect: () => setReceiving(true),
                },
              owes && {
                label: 'Enviar saldo',
                disabled: !open.data,
                onSelect: () => setSharing(true),
              },
              !!phone && { label: 'WhatsApp', href: whatsappUrl(phone, ''), external: true },
              {
                label: selling && !customer.anonymized ? 'Editar' : 'Ver cadastro',
                onSelect: () => setEditing(true),
              },
              selling &&
                !customer.anonymized && {
                  label: customer.archived ? 'Restaurar' : 'Arquivar',
                  disabled: archive.isPending,
                  onSelect: () => archive.mutate(),
                },
              // A pedido do cliente (LGPD): só quem gerencia a loja, e não tem volta.
              can('store.manage') &&
                !customer.anonymized && {
                  label: 'Apagar dados pessoais',
                  danger: true,
                  disabled: anonymize.isPending,
                  onSelect: async () => {
                    const sure = await ask({
                      title: `Apagar os dados de ${customer.name}?`,
                      text: 'Use quando o cliente pedir a exclusão. Nome, telefones, e-mail, endereço e observações são apagados, e o cadastro fica arquivado como "Cliente removido". Os pedidos e pagamentos continuam. Não há como desfazer.',
                      confirm: 'Apagar dados pessoais',
                    });
                    if (sure) anonymize.mutate();
                  },
                },
            ]}
          />
        }
      >
        <KeyFigures
          figures={[
            {
              label: 'Saldo devedor',
              value: balance === null ? '–' : amount(balance),
              note: history?.owingSince ? `o mais antigo desde ${day(history.owingSince)}` : null,
            },
            { label: 'Total comprado', value: purchased === null ? '–' : amount(purchased) },
            {
              label: 'Pedidos',
              value: history?.orders ?? '–',
              note: history?.lastOrderOn ? `o último em ${day(history.lastOrderOn)}` : null,
            },
            { label: 'Ticket médio', value: ticket },
          ]}
        />
      </PageHeader>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          {orders.data ? (
            <Orders orders={orders.data.items} amount={amount} selling={selling} />
          ) : (
            <QueryState error={orders.error} onRetry={() => orders.refetch()} />
          )}
          {history ? (
            <Payments payments={history.payments} amount={amount} />
          ) : (
            <QueryState error={activity.error} onRetry={() => activity.refetch()} />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Panel title="Contato">
            {contact.length > 0 ? (
              <Facts facts={contact} />
            ) : (
              <p className="py-3 text-text-muted">Nenhum dado de contato.</p>
            )}
          </Panel>
          {history && history.products.length > 0 ? (
            <MostBought products={history.products} amount={amount} />
          ) : null}
        </div>
      </div>

      {editing ? <CustomerForm customer={customer} onClose={() => setEditing(false)} /> : null}
      {receiving && open.data ? (
        <ReceiptSheet
          customer={{ id: customer.id, name: customer.name }}
          orders={open.data.items}
          onClose={() => setReceiving(false)}
        />
      ) : null}
      {sharing && open.data && balance ? (
        <ShareSheet
          title="Enviar saldo"
          text={balanceText(customer.name, open.data.items, organization, balance)}
          phone={phone}
          onClose={() => setSharing(false)}
        />
      ) : null}
    </>
  );
}

const head = 'px-2 py-2 text-right font-medium';

function Orders({
  orders,
  amount,
  selling,
}: {
  orders: OrderSummaryDto[];
  amount: (minor: string | bigint) => string;
  selling: boolean;
}) {
  const { visible, pagination } = useClientPages(orders, ORDERS_PAGE);
  return (
    <Panel title="Pedidos">
      {orders.length === 0 ? (
        <p className="py-3 text-text-muted">Nenhum pedido ainda.</p>
      ) : (
        <>
          <table className="rows w-full text-right text-[13px]">
            <caption className="sr-only">Pedidos do cliente</caption>
            <thead className="sr-only">
              <tr>
                <th scope="col" className="py-2 text-left font-medium">
                  Pedido
                </th>
                <th scope="col" className={`hidden text-left! md:table-cell ${head}`}>
                  Situação
                </th>
                <th scope="col" className={`hidden sm:table-cell ${head}`}>
                  Total
                </th>
                <th scope="col" className={head}>
                  Saldo
                </th>
                <th scope="col" className="py-2">
                  <span className="sr-only">Ação</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((order) => {
                const balance = balanceOf(order);
                const ready = order.fulfillmentStatus === 'ready_for_delivery';
                const action =
                  selling && ready ? 'Entregar' : selling && balance > 0n ? 'Receber' : null;
                return (
                  <tr key={order.id} className="h-18">
                    <th scope="row" className="w-full text-left font-normal">
                      <Link
                        href={`/pedidos/${order.number}`}
                        className="flex items-center gap-3 py-2"
                      >
                        <PhotoStack products={order.preview} max={1} />
                        <span className="min-w-0">
                          <span className="block text-[15px] font-semibold">
                            Pedido #{order.number}
                          </span>
                          <span className="block text-xs text-text-muted">
                            {formatShortDate(new Date(order.createdAt))}
                          </span>
                        </span>
                      </Link>
                    </th>
                    <td className="hidden whitespace-nowrap px-2 text-left md:table-cell">
                      <Track order={order} className="mb-1.5 w-36" />
                      <FulfillmentIndicator status={order.fulfillmentStatus} />
                    </td>
                    <td className="hidden whitespace-nowrap px-2 font-mono text-[15px] font-semibold sm:table-cell">
                      {amount(order.totalMinor)}
                    </td>
                    <td className="whitespace-nowrap px-2 font-mono">
                      {balance > 0n ? (
                        // Âmbar só quando a mercadoria já saiu (a regra da lista de pedidos).
                        <span
                          className={order.fulfillmentStatus === 'delivered' ? 'text-warning' : ''}
                        >
                          falta {amount(balance)}
                        </span>
                      ) : (
                        <span className="text-text-muted">
                          {order.lifecycle === 'confirmed' ? 'pago' : '–'}
                        </span>
                      )}
                    </td>
                    <td className="py-1 pl-2">
                      {action ? (
                        <Link
                          href={`/pedidos/${order.number}`}
                          className={buttonClass('secondary', 'sm')}
                        >
                          {action}
                        </Link>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Pagination label="pedidos do cliente" {...pagination} />
        </>
      )}
    </Panel>
  );
}

function Payments({
  payments,
  amount,
}: {
  payments: CustomerActivityDto['payments'];
  amount: (minor: string) => string;
}) {
  const { visible, pagination } = useClientPages(payments, ORDERS_PAGE);
  return (
    <Panel title="Pagamentos">
      {payments.length === 0 ? (
        <p className="py-3 text-text-muted">Nenhum pagamento registrado.</p>
      ) : (
        <>
          <ul className="row-list">
            {visible.map((payment) => {
              const refund = payment.amountMinor.startsWith('-');
              return (
                <li key={payment.id}>
                  <Link
                    href={`/pedidos/${payment.orderNumber}`}
                    className="flex min-h-12 items-center justify-between gap-3 py-2 text-[13px] hover:bg-surface-subtle"
                  >
                    <span>
                      {formatShortDate(new Date(payment.paidAt))}
                      <span className="block text-xs text-text-muted">
                        {refund ? 'Estorno' : 'Pagamento'} · Pedido #{payment.orderNumber} ·{' '}
                        {paymentMethodLabels[payment.method]}
                      </span>
                    </span>
                    <span className={`font-mono ${refund ? 'text-danger' : ''}`}>
                      {amount(payment.amountMinor)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <Pagination label="pagamentos do cliente" {...pagination} />
        </>
      )}
    </Panel>
  );
}

function MostBought({
  products,
  amount,
}: {
  products: CustomerActivityDto['products'];
  amount: (minor: string) => string;
}) {
  return (
    <Panel title="O que mais compra">
      <table className="rows w-full text-right text-[13px]">
        <caption className="sr-only">Produtos mais comprados</caption>
        <thead>
          <tr className="border-b border-border text-xs text-text-muted">
            <th scope="col" className="py-2 text-left font-medium">
              Produto
            </th>
            <th scope="col" className={head}>
              Unid.
            </th>
            <th scope="col" className="py-2 pl-2 font-medium">
              Valor
            </th>
          </tr>
        </thead>
        <tbody>
          {products.map((product) => (
            <tr key={product.productId}>
              <th scope="row" className="w-full max-w-0 truncate py-2.5 text-left font-normal">
                <Link href={`/produtos/${product.productId}`} className="hover:text-accent-text">
                  {product.name}
                </Link>
              </th>
              <td className="px-2 font-mono">{product.units}</td>
              <td className="whitespace-nowrap pl-2 font-mono">{amount(product.salesMinor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

/** A ficha pelo endereço: o número na loja ou o id dos links antigos. */
export function CustomerPage({ param }: { param: string }) {
  return (
    <RecordAddress kind="customer" param={param}>
      {(id) => <CustomerScreen key={id} id={id} />}
    </RecordAddress>
  );
}
