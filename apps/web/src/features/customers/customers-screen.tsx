'use client';

import type { CustomerRowDto } from '@ordely/contracts';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { SearchField } from '@/components/ui/field';
import { PhotoStack } from '@/components/ui/product-photo';
import { StageTabs, TabTotal } from '@/components/ui/stage-tabs';
import { PagedList, usePagedList } from '@/features/list/paged-list';
import { useFilters, useSearchShortcut } from '@/features/list/use-filters';
import { ordersApi } from '@/features/orders/api';
import { amountIn } from '@/features/orders/labels';
import { useSession } from '@/features/session/session-gate';
import { formatPhone, formatShortDate } from '@/lib/format';
import { messages } from '@/messages/pt-BR';
import { type CustomerStatus, customersApi } from './api';
import { CustomerForm } from './customer-form';

const TABS: { value: CustomerStatus; slug: string; label: string }[] = [
  { value: 'owing', slug: 'saldo', label: 'Com saldo' },
  { value: 'active', slug: 'todos', label: 'Todos' },
  { value: 'archived', slug: 'arquivados', label: 'Arquivados' },
];

export function CustomersScreen() {
  const { params, set, search, setSearch, term } = useFilters();
  const { organization, can } = useSession();
  const editable = can('sales.write');
  const amount = amountIn(organization.baseCurrency);
  const searchRef = useSearchShortcut();
  const router = useRouter();
  const [creating, setCreating] = useState(false);

  const counts = useQuery({
    queryKey: ['customers', 'counts', term],
    retry: 1,
    queryFn: async () => {
      const [owing, active, archived] = await Promise.all(
        TABS.map((tab) => customersApi.list({ status: tab.value, search: term, limit: 1 })),
      );
      return { owing: owing!.total, active: active!.total, archived: archived!.total };
    },
  });
  // Sem escolha, quem deve vem primeiro; numa busca, todos.
  const chosen = TABS.find((tab) => tab.slug === params.get('situacao'))?.value;
  const status: CustomerStatus | undefined =
    chosen ??
    (term
      ? 'active'
      : counts.data
        ? counts.data.owing > 0
          ? 'owing'
          : 'active'
        : counts.isError
          ? 'active'
          : undefined);

  // O total em aberto da loja é do financeiro.
  const receivable = useQuery({
    queryKey: ['orders', 'overview', ''],
    queryFn: () => ordersApi.overview(),
    enabled: can('finance.read'),
  });

  const newCustomer = editable ? (
    <Button variant="primary" onClick={() => setCreating(true)}>
      Novo cliente
    </Button>
  ) : null;

  return (
    <>
      <PageHeader
        title={messages.nav.customers}
        description={
          counts.data
            ? term
              ? `${counts.data.active} encontrados`
              : `${counts.data.active} ativos · ${counts.data.owing} com saldo`
            : undefined
        }
        actions={newCustomer}
      />
      {counts.isError ? (
        <div
          role="alert"
          className="mb-4 flex flex-wrap items-center gap-3 border-y border-border py-3 text-[13px]"
        >
          <span>Não foi possível atualizar as contagens de clientes.</span>
          <Button size="sm" onClick={() => void counts.refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        <SearchField
          full
          ref={searchRef}
          label="Buscar por nome ou telefone"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <StageTabs
          label="Situação"
          tabs={TABS.map(({ value, label }) => ({ value, label }))}
          value={status ?? 'active'}
          onChange={(value) => set('situacao', TABS.find((tab) => tab.value === value)!.slug)}
        />
      </div>
      {status && counts.data ? (
        <TabTotal
          value={
            status === 'owing' && !term && receivable.data?.receivableMinor
              ? amount(receivable.data.receivableMinor)
              : undefined
          }
        >
          {status === 'owing' && !term && receivable.data?.receivableMinor ? (
            <span>em aberto</span>
          ) : null}
          <span>
            {counts.data[status]} {counts.data[status] === 1 ? 'cliente' : 'clientes'}
          </span>
        </TabTotal>
      ) : null}
      {status ? (
        <List
          key={status}
          status={status}
          term={term}
          amount={amount}
          onClear={() => setSearch('')}
          onOpen={(customer) => router.push(`/clientes/${customer.number}`)}
        />
      ) : null}
      {creating ? <CustomerForm customer={null} onClose={() => setCreating(false)} /> : null}
    </>
  );
}

function List({
  status,
  term,
  amount,
  onClear,
  onOpen,
}: {
  status: CustomerStatus;
  term: string;
  amount: (minor: string) => string;
  onClear: () => void;
  onOpen: (customer: CustomerRowDto) => void;
}) {
  const list = usePagedList(['customers', 'list', status, term], (offset) =>
    customersApi.list({ status, search: term, offset }),
  );
  return (
    <PagedList
      label="clientes"
      list={list}
      empty={
        term ? (
          <>
            <p>Nenhum cliente encontrado para “{term}”.</p>
            <Button className="mt-3" onClick={onClear}>
              Limpar busca
            </Button>
          </>
        ) : status === 'archived' ? (
          'Nenhum cliente arquivado.'
        ) : status === 'owing' ? (
          'Ninguém está devendo.'
        ) : (
          'Cadastre o primeiro cliente: só o nome é obrigatório.'
        )
      }
    >
      {(items) => (
        <>
          <div
            aria-hidden="true"
            className="mt-3 hidden grid-cols-[minmax(0,1fr)_minmax(0,15rem)_8rem_8rem] gap-4 border-b border-border pb-2 text-xs text-text-muted md:grid"
          >
            <span>Cliente</span>
            <span>Produtos comprados</span>
            <span className="text-right">Total comprado</span>
            <span className="text-right">A receber</span>
          </div>
          <ul aria-label={messages.nav.customers} className="mt-1">
            {items.map((customer) => (
              <li key={customer.id} className="border-b border-border last:border-b-0">
                <Row customer={customer} amount={amount} onOpen={() => onOpen(customer)} />
              </li>
            ))}
          </ul>
        </>
      )}
    </PagedList>
  );
}

function Row({
  customer,
  amount,
  onOpen,
}: {
  customer: CustomerRowDto;
  amount: (minor: string) => string;
  onOpen: () => void;
}) {
  const number = customer.whatsapp ?? customer.phone;
  const owes = customer.balanceMinor !== '0';
  const contact = number ? formatPhone(number) : (customer.email ?? 'Sem contato');
  const about = [
    customer.orders > 0
      ? `${customer.orders} ${customer.orders === 1 ? 'pedido' : 'pedidos'}`
      : null,
    customer.lastOrderOn
      ? `último em ${formatShortDate(new Date(`${customer.lastOrderOn}T12:00:00Z`))}`
      : null,
  ];
  return (
    <button
      type="button"
      onClick={onOpen}
      className="-mx-2 grid min-h-16 w-[calc(100%+1rem)] grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-lg px-2 py-2.5 text-left -outline-offset-2 hover:bg-surface-subtle md:grid-cols-[minmax(0,1fr)_minmax(0,15rem)_8rem_8rem]"
    >
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-semibold md:text-[14px]">
          {customer.name}
        </span>
        <span className="block truncate text-xs text-text-muted">
          {/* No celular, o contato só aparece quando não há pedidos a contar. */}
          <span className={customer.orders > 0 ? 'max-md:hidden' : ''}>
            {contact}
            {customer.orders > 0 ? ' · ' : ''}
          </span>
          {about.filter(Boolean).join(' · ')}
        </span>
      </span>
      <span className="hidden min-w-0 items-center gap-2.5 md:flex">
        {customer.products.length > 0 ? (
          <>
            <PhotoStack products={customer.products} size="sm" max={1} />
            <span className="min-w-0 text-xs text-text-muted">
              <span className="sr-only">Mais compra: </span>
              <span className="line-clamp-2">
                {customer.products.map((product) => product.name).join(', ')}
              </span>
            </span>
          </>
        ) : null}
      </span>
      <span className="hidden text-right md:block">
        {customer.orders > 0 ? (
          <>
            <span className="block font-mono text-[13px]">{amount(customer.purchasedMinor)}</span>
            <span className="block text-xs text-text-muted">comprado</span>
          </>
        ) : null}
      </span>
      <span className="text-right">
        {owes ? (
          <>
            <span className="block font-mono text-[13px] font-semibold">
              {amount(customer.balanceMinor)}
            </span>
            <span className="block text-xs text-text-muted">a receber</span>
          </>
        ) : (
          <span className="text-xs text-text-muted">
            {customer.orders > 0 ? 'em dia' : 'sem pedidos'}
          </span>
        )}
      </span>
    </button>
  );
}
