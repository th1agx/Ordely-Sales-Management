'use client';

import type { OrderFilter, OrderOverviewDto, OrderSummaryDto } from '@ordely/contracts';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Button, buttonClass } from '@/components/ui/button';
import { SearchField } from '@/components/ui/field';
import { KeyFigures } from '@/components/ui/key-figures';
import { Pagination, pageRange, usePage } from '@/components/ui/pagination';
import { ListSkeleton } from '@/components/ui/record-list';
import { StageTabs, TabTotal } from '@/components/ui/stage-tabs';
import { customersApi } from '@/features/customers/api';
import { useFilters, useSearchShortcut } from '@/features/list/use-filters';
import { useSession } from '@/features/session/session-gate';
import { QueryState } from '@/features/settings/section';
import { useMedia } from '@/lib/use-media';
import { messages } from '@/messages/pt-BR';
import { ordersApi } from './api';
import { amountIn } from './labels';
import { OrderRail } from './order-rail';
import { OrderRows } from './order-rows';
import { Usd } from './usd';

interface Stage {
  filter: OrderFilter;
  slug: string;
  label: string;
  /** O que a soma da aba quer dizer, e qual soma mostrar. */
  sum: { of: 'totalMinor' | 'balanceMinor'; text: string };
  empty: string;
}

const stage = (
  filter: OrderFilter,
  slug: string,
  label: string,
  of: Stage['sum']['of'],
  text: string,
  empty: string,
): Stage => ({ filter, slug, label, sum: { of, text }, empty });

const STAGES: Stage[] = [
  stage('all', 'todos', 'Todos', 'totalMinor', 'vendidos', messages.empty.orders),
  stage(
    'ready',
    'prontos',
    'Entregar',
    'balanceMinor',
    'a receber na entrega',
    'Nada para entregar agora.',
  ),
  stage(
    'awaiting',
    'aguardando',
    'Comprar',
    'totalMinor',
    'em pedidos esperando compra',
    'Nada para comprar agora.',
  ),
  stage(
    'to_receive',
    'receber',
    'Receber',
    'balanceMinor',
    'em aberto de pedidos entregues',
    'Nenhum pedido entregue com saldo.',
  ),
  stage('draft', 'rascunhos', 'Rascunhos', 'totalMinor', 'em rascunhos', 'Nenhum rascunho.'),
  stage(
    'done',
    'concluidos',
    'Concluídos',
    'totalMinor',
    'entregues e pagos',
    'Nenhum pedido concluído ainda.',
  ),
  stage(
    'cancelled',
    'cancelados',
    'Cancelados',
    'totalMinor',
    'cancelados',
    'Nenhum pedido cancelado.',
  ),
  // Só aparece quando um atalho leva até ela.
  stage(
    'with_balance',
    'saldo',
    'Com saldo',
    'balanceMinor',
    'a receber',
    'Nenhum pedido com saldo.',
  ),
];

/** Sem escolha, abre na primeira etapa que tem algo a fazer. */
function firstStage(counts: OrderOverviewDto['counts']): OrderFilter {
  return (['ready', 'awaiting', 'to_receive'] as const).find((name) => counts[name] > 0) ?? 'all';
}

const ORDERS_PAGE = 30;
const WIDE = '(min-width: 1280px)';

export function OrdersScreen() {
  const router = useRouter();
  const { organization, can } = useSession();
  const selling = can('sales.write');
  const amount = amountIn(organization.baseCurrency);
  const { params, set, search, setSearch, term } = useFilters();
  const searchRef = useSearchShortcut();
  const customerId = params.get('cliente') ?? undefined;
  const chosen = STAGES.find((item) => item.slug === params.get('filtro'));

  const overview = useQuery({
    queryKey: ['orders', 'overview', customerId ?? ''],
    queryFn: () => ordersApi.overview(customerId),
  });
  const counts = overview.data?.counts;
  // Quem busca um nome ou filtra um cliente procura em todas as etapas.
  const fallback: OrderFilter | undefined =
    term || customerId ? 'all' : counts ? firstStage(counts) : undefined;
  const filter = chosen?.filter ?? fallback;
  const current = STAGES.find((item) => item.filter === filter);

  const customer = useQuery({
    queryKey: ['customers', 'one', customerId],
    queryFn: () => customersApi.get(customerId!),
    enabled: Boolean(customerId),
  });
  const list = useInfiniteQuery({
    queryKey: ['orders', 'list', filter, term, customerId ?? ''],
    queryFn: ({ pageParam }) =>
      ordersApi.list({
        filter: filter!,
        search: term,
        ...(customerId ? { customerId } : {}),
        ...(pageParam ? { cursor: pageParam } : {}),
        limit: ORDERS_PAGE,
      }),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
    enabled: filter !== undefined,
  });
  // O servidor pagina por cursor: as páginas já lidas ficam guardadas para voltar.
  const [wanted, setPage] = usePage(`${filter}|${term}|${customerId ?? ''}`);
  const loaded = list.data?.pages.length ?? 1;
  const page = Math.min(wanted, loaded);
  const orders = list.data?.pages[page - 1]?.items;

  // Nas telas largas, o pedido abre ao lado; nas outras, na tela dele.
  const wide = useMedia(WIDE);
  const [picked, setPicked] = useState<string | null>(null);
  const selected =
    wide && picked ? (orders?.find((order) => order.id === picked)?.id ?? null) : null;
  const open = (order: OrderSummaryDto) =>
    wide ? setPicked(order.id) : router.push(`/pedidos/${order.number}`);

  async function turn(next: number) {
    if (next > loaded) await list.fetchNextPage();
    setPage(next);
    window.scrollTo({ top: 0 });
  }

  // As contagens não consideram a busca: com ela, não se sabe o total.
  const total = term || !filter ? undefined : counts?.[filter];
  const sums = filter ? overview.data?.amounts?.[filter] : undefined;
  // Em "Todos", só os confirmados contam: rascunho e cancelado não são venda.
  const sum = filter === 'all' ? overview.data?.purchasedMinor : current && sums?.[current.sum.of];
  const inProgress = counts ? counts.ready + counts.awaiting + counts.to_receive : 0;
  const tabs = STAGES.filter(
    (item) =>
      item.filter === filter ||
      (item.filter !== 'with_balance' &&
        ((item.filter !== 'draft' && item.filter !== 'cancelled') ||
          (counts?.[item.filter] ?? 0) > 0)),
  );
  const filtered = Boolean(term || customerId);

  return (
    <>
      <PageHeader
        title={messages.nav.orders}
        description={counts ? `${inProgress} em andamento` : undefined}
        actions={
          selling ? (
            <Link href="/pedidos/novo" className={buttonClass('primary')}>
              Novo pedido
            </Link>
          ) : undefined
        }
      >
        {counts ? (
          <KeyFigures
            figures={[
              {
                label: 'Para comprar',
                value: counts.awaiting,
                note: counts.awaiting === 1 ? 'pedido esperando' : 'pedidos esperando',
              },
              {
                label: 'Prontos para entrega',
                value: counts.ready,
                note: counts.ready === 1 ? 'pedido' : 'pedidos',
              },
              ...(overview.data?.receivableMinor && (can('finance.read') || customerId)
                ? [
                    {
                      label: 'A receber',
                      value: amount(overview.data.receivableMinor),
                      note: `${counts.to_receive} ${counts.to_receive === 1 ? 'entregue' : 'entregues'} com saldo`,
                    },
                  ]
                : []),
            ]}
          />
        ) : null}
      </PageHeader>
      <div className={selected ? 'grid grid-cols-[minmax(0,1fr)_380px] items-start gap-6' : ''}>
        <div className="@container min-w-0">
          <div className="flex flex-col gap-2 @4xl:flex-row-reverse @4xl:items-center @4xl:justify-between">
            <SearchField
              ref={searchRef}
              label="Buscar por cliente ou número"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {customerId ? (
              <Button className="self-start" onClick={() => set('cliente', '')}>
                Cliente: {customer.data?.name ?? '…'} <X size={14} aria-label="remover filtro" />
              </Button>
            ) : null}
            <StageTabs
              label="Etapa"
              tabs={tabs.map((item) => ({
                value: item.filter,
                label: item.label,
                ...(counts && item.filter !== 'all' ? { count: counts[item.filter] } : {}),
              }))}
              value={filter ?? 'all'}
              onChange={(value) =>
                set('filtro', STAGES.find((item) => item.filter === value)!.slug)
              }
            />
          </div>
          {current && counts ? (
            <TabTotal value={sums && sum && !term ? amount(sum) : undefined}>
              {sums && sum && !term ? (
                <>
                  <Usd minor={sum} currency={organization.baseCurrency} className="" />
                  <span>{current.sum.text}</span>
                </>
              ) : null}
              {total === undefined ? null : (
                <span>
                  {total} {total === 1 ? 'pedido' : 'pedidos'}
                </span>
              )}
            </TabTotal>
          ) : null}

          {!orders ? (
            list.error || overview.error ? (
              <QueryState
                error={list.error ?? overview.error}
                onRetry={() => {
                  void overview.refetch();
                  void list.refetch();
                }}
              />
            ) : (
              <ListSkeleton />
            )
          ) : orders.length === 0 ? (
            counts?.all === 0 && !filtered ? (
              <EmptyState
                title="Nenhum pedido ainda"
                action={
                  selling ? (
                    <Link href="/pedidos/novo" className={buttonClass('primary')}>
                      Registrar o primeiro pedido
                    </Link>
                  ) : null
                }
              >
                {messages.empty.orders}
              </EmptyState>
            ) : (
              <EmptyState>
                {filtered ? (
                  <>
                    <p>Nenhum pedido com esses filtros.</p>
                    <Button
                      className="mt-3"
                      onClick={() => {
                        setSearch('');
                        router.replace('/pedidos', { scroll: false });
                      }}
                    >
                      Limpar filtros
                    </Button>
                  </>
                ) : (
                  <p>{current?.empty}</p>
                )}
              </EmptyState>
            )
          ) : (
            <>
              <OrderRows orders={orders} selected={selected} onOpen={open} />
              <Pagination
                label="pedidos"
                range={pageRange(page, ORDERS_PAGE, orders.length, total)}
                total={total}
                hasNext={page < loaded || Boolean(list.hasNextPage)}
                busy={list.isFetchingNextPage}
                onChange={turn}
              />
            </>
          )}
        </div>
        {selected ? <OrderRail id={selected} onClose={() => setPicked(null)} /> : null}
      </div>
    </>
  );
}
