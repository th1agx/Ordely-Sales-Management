'use client';

import type { CustomerRowDto } from '@ordely/contracts';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Button, buttonClass } from '@/components/ui/button';
import { Initials } from '@/components/ui/initials';
import { KeyFigures } from '@/components/ui/key-figures';
import { SearchField } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { StageTabs, TabTotal } from '@/components/ui/stage-tabs';
import { PagedList, usePagedList } from '@/features/list/paged-list';
import { useFilters, useSearchShortcut } from '@/features/list/use-filters';
import { ordersApi } from '@/features/orders/api';
import { amountIn } from '@/features/orders/labels';
import { whatsappUrl } from '@/features/orders/share';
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

const SORTS = [
  { value: 'name', slug: '', label: 'Nome' },
  { value: 'balance', slug: 'saldo', label: 'Maior saldo' },
  { value: 'purchased', slug: 'compras', label: 'Maior valor comprado' },
  { value: 'recent', slug: 'recentes', label: 'Pedido mais recente' },
] as const;
type Sort = (typeof SORTS)[number]['value'];

export function CustomersScreen() {
  const { params, set, search, setSearch, term } = useFilters();
  const { organization, can } = useSession();
  const editable = can('sales.write');
  const amount = amountIn(organization.baseCurrency);
  const searchRef = useSearchShortcut();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const sort: Sort = SORTS.find((option) => option.slug === params.get('ordem'))?.value ?? 'name';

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
      >
        {counts.data && !term ? (
          <KeyFigures
            figures={[
              ...(receivable.data?.receivableMinor
                ? [
                    {
                      label: 'A receber',
                      value: amount(receivable.data.receivableMinor),
                      note: 'de pedidos em aberto',
                    },
                  ]
                : []),
              { label: 'Com saldo', value: counts.data.owing, note: 'ainda devem' },
              { label: 'Ativos', value: counts.data.active, note: 'cadastrados' },
            ]}
          />
        ) : null}
      </PageHeader>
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
      <div className="min-w-0">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
          <div className="min-w-0 sm:w-80">
            <SearchField
              full
              ref={searchRef}
              label="Buscar por nome ou telefone"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          {/* Numa busca, a ordem é a de semelhança. */}
          {term ? null : (
            <Select
              label="Ordenar"
              className="sm:w-56!"
              value={sort}
              options={SORTS.map(({ value, label }) => ({ value, label }))}
              onChange={(value) =>
                set('ordem', SORTS.find((option) => option.value === value)!.slug)
              }
            />
          )}
        </div>
        <div className="mt-2">
          <StageTabs
            label="Situação"
            tabs={TABS.map(({ value, label }) => ({
              value,
              label,
              ...(counts.data ? { count: counts.data[value] } : {}),
            }))}
            value={status ?? 'active'}
            onChange={(value) => set('situacao', TABS.find((tab) => tab.value === value)!.slug)}
          />
        </div>
        {status && counts.data ? (
          <div>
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
          </div>
        ) : null}
        {status ? (
          <List
            key={status}
            status={status}
            term={term}
            sort={sort}
            selling={editable}
            onCreate={editable ? () => setCreating(true) : undefined}
            amount={amount}
            onClear={() => setSearch('')}
            onOpen={(customer) => router.push(`/clientes/${customer.number}`)}
          />
        ) : null}
      </div>
      {creating ? <CustomerForm customer={null} onClose={() => setCreating(false)} /> : null}
    </>
  );
}

function List({
  status,
  term,
  sort,
  selling,
  onCreate,
  amount,
  onClear,
  onOpen,
}: {
  status: CustomerStatus;
  term: string;
  sort: Sort;
  selling: boolean;
  onCreate: (() => void) | undefined;
  amount: (minor: string) => string;
  onClear: () => void;
  onOpen: (customer: CustomerRowDto) => void;
}) {
  const first = status === 'active' && !term;
  const list = usePagedList(['customers', 'list', status, term, sort], (offset) =>
    customersApi.list({ status, search: term, sort, offset }),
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
          'Nenhum cliente.'
        )
      }
      {...(first
        ? {
            firstUse: (
              <EmptyState
                title="Nenhum cliente ainda"
                action={
                  onCreate ? (
                    <Button variant="primary" onClick={onCreate}>
                      Cadastrar o primeiro cliente
                    </Button>
                  ) : null
                }
              >
                Só o nome é obrigatório. Cada cliente reúne pedidos, pagamentos e o que falta
                receber.
              </EmptyState>
            ),
          }
        : {})}
    >
      {(items) => (
        <>
          <ul aria-label={messages.nav.customers} className="row-list cards mt-3">
            {items.map((customer) => (
              <li key={customer.id} className="flex items-center gap-3">
                <Row customer={customer} amount={amount} onOpen={() => onOpen(customer)} />
                <RowActions customer={customer} selling={selling && status !== 'archived'} />
              </li>
            ))}
          </ul>
        </>
      )}
    </PagedList>
  );
}

/** O que se faz com um cliente sem abrir a ficha; no celular, a linha inteira abre. */
function RowActions({ customer, selling }: { customer: CustomerRowDto; selling: boolean }) {
  const number = customer.whatsapp ?? customer.phone;
  return (
    <span className="hidden w-56 shrink-0 justify-end gap-1 md:flex">
      {number ? (
        <a
          href={whatsappUrl(number, '')}
          target="_blank"
          rel="noreferrer"
          aria-label={`WhatsApp de ${customer.name}`}
          className={buttonClass('secondary', 'sm')}
        >
          WhatsApp
        </a>
      ) : null}
      {selling ? (
        <Link
          href={`/pedidos/novo?cliente=${customer.id}`}
          aria-label={`Novo pedido para ${customer.name}`}
          className={buttonClass('secondary', 'sm')}
        >
          Novo pedido
        </Link>
      ) : null}
    </span>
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
  const contact = number ? formatPhone(number) : customer.email;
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
      className="grid min-h-18 min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-3 text-left -outline-offset-2 md:grid-cols-[minmax(0,1fr)_9rem_9rem]"
    >
      <span className="flex min-w-0 items-center gap-3.5">
        <Initials name={customer.name} />
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold">{customer.name}</span>
          <span className="block truncate text-xs text-text-muted">
            {[contact, ...about].filter(Boolean).join(' · ') || 'Sem contato'}
          </span>
          {customer.products.length > 0 ? (
            <span className="block truncate text-xs text-text-muted">
              {customer.products.map((product) => product.name).join(', ')}
            </span>
          ) : null}
        </span>
      </span>
      <span className="hidden text-right md:block">
        {customer.orders > 0 ? (
          <>
            <span className="block font-mono text-[15px] font-semibold">
              {amount(customer.purchasedMinor)}
            </span>
            <span className="block text-xs text-text-muted">comprado</span>
          </>
        ) : null}
      </span>
      <span className="text-right">
        {owes ? (
          <>
            <span className="block font-mono text-[15px] font-semibold">
              {amount(customer.balanceMinor)}
            </span>
            <span className="block text-xs text-warning">a receber</span>
          </>
        ) : (
          <span className="text-[13px] text-text-muted">
            {customer.orders > 0 ? 'em dia' : 'sem pedidos'}
          </span>
        )}
      </span>
    </button>
  );
}
