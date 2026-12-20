'use client';

import type { CycleDto, CycleRowDto } from '@ordely/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Actions } from '@/components/ui/actions';
import { Figure } from '@/components/ui/figure';
import { TabPanel } from '@/components/ui/tab-panel';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { SearchField } from '@/components/ui/field';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { ProductPhoto } from '@/components/ui/product-photo';
import { PageSkeleton } from '@/components/ui/loading';
import { Sheet } from '@/components/ui/sheet';
import { StageTabs, TabTotal } from '@/components/ui/stage-tabs';
import { Tile } from '@/components/ui/tile';
import { useToast } from '@/components/ui/toast';
import { Units } from '@/components/ui/units';
import { FormError } from '@/features/auth/auth-shell';
import { useFilters, useSearchShortcut } from '@/features/list/use-filters';
import { amountIn, asCurrency } from '@/features/orders/labels';
import { ShareSheet } from '@/features/orders/share-sheet';
import { cycleResultKey, resultsApi } from '@/features/results/api';
import { CycleResultSection } from '@/features/results/cycle-result';
import { ExchangeSheet } from '@/features/results/exchange-sheet';
import { ExpenseSheet } from '@/features/results/expense-sheet';
import { useSession } from '@/features/session/session-gate';
import { QueryState } from '@/features/settings/section';
import { downloadXlsx } from '@/lib/xlsx';
import { PROPOSAL_KEY, cycleKey, purchasingApi } from './api';
import { BatchPurchaseSheet } from './batch-sheet';
import { CycleOrders, CyclePurchases } from './cycle-tables';
import {
  filterTabs,
  LIST_FILTERS,
  type ListFilter,
  STATE_LABELS,
  byCategory,
  matchesSearch,
  missingText,
  waitingFor,
} from './list-logic';
import { OrderPicker, toggled } from './order-picker';
import { PrintList } from './print-list';
import { ProductSheet } from './product-sheet';
import { ProductPurchaseSheet } from './purchase-sheet';
import { cycleList, cycleReport } from './report';
import { useRefreshPurchasing } from './refresh';
import { RecordAddress, useCanonicalAddress } from '@/features/records/record-address';
import { recordPath } from '@/features/records/record-paths';

type Panel =
  | { productId: string; purchaseId?: string }
  | 'batch'
  | 'orders'
  | 'other'
  | 'share'
  | 'expense'
  | 'exchange'
  | 'orderList'
  | 'purchaseList'
  | null;

const ALL = 'Todas';
const categoryOf = (row: CycleRowDto) => row.categoryName ?? 'Sem categoria';

type View = 'products' | 'orders' | 'purchases';
const VIEWS: Record<View, string> = {
  products: 'Produtos',
  orders: 'Pedidos',
  purchases: 'Compras feitas',
};

const VIEW_ORDER = Object.keys(VIEWS) as View[];
const FILTER_ORDER = Object.keys(LIST_FILTERS) as ListFilter[];

export function CycleScreen({ id }: { id: string }) {
  const cycle = useQuery({ queryKey: cycleKey(id), queryFn: () => purchasingApi.cycle(id) });
  useCanonicalAddress(cycle.data ? recordPath('cycle', cycle.data.number) : null);
  if (cycle.data) return <CycleView cycle={cycle.data} />;
  return cycle.error ? (
    <QueryState error={cycle.error} onRetry={() => cycle.refetch()} />
  ) : (
    <PageSkeleton />
  );
}

function CycleView({ cycle }: { cycle: CycleDto }) {
  const { organization } = useSession();
  const base = asCurrency(organization.baseCurrency);
  const amount = amountIn(base);
  const notify = useToast();
  const ask = useConfirm();
  const refresh = useRefreshPurchasing();
  const { params, set, search, setSearch, term } = useFilters();
  const searchRef = useSearchShortcut();
  const [panel, setPanel] = useState<Panel>(null);
  const [view, setView] = useState<View>('products');
  const open = cycle.status === 'open';
  const result = useQuery({
    queryKey: cycleResultKey(cycle.id),
    queryFn: () => resultsApi.cycle(cycle.id),
  });
  const fix = open
    ? (productId: string, purchaseId: string) => setPanel({ productId, purchaseId })
    : undefined;

  const slug = params.get('filtro') ?? '';
  const fallback: ListFilter = open ? 'missing' : 'all';
  const filter =
    (Object.keys(LIST_FILTERS) as ListFilter[]).find(
      (name) => slug && LIST_FILTERS[name].slug === slug,
    ) ?? fallback;
  const categories = byCategory(cycle.rows).map(([name]) => name);
  const wanted = params.get('categoria') ?? '';
  const category = categories.includes(wanted) ? wanted : ALL;
  const inCategory = cycle.rows.filter(
    (row) => matchesSearch(row, term) && (category === ALL || categoryOf(row) === category),
  );
  // Em "Todas", os produtos de uma categoria continuam juntos.
  const visible = byCategory(inCategory.filter(LIST_FILTERS[filter].match)).flatMap(
    ([, rows]) => rows,
  );
  const toSpend = visible
    .filter((row) => !row.unavailable)
    .reduce((sum, row) => sum + BigInt(row.remainingEstimateMinor ?? '0'), 0n);
  const selected =
    panel && typeof panel === 'object'
      ? cycle.rows.find((row) => row.productId === panel.productId)
      : undefined;

  // Lê de novo antes de gerar: o relatório sai com os pagamentos e as sobras de agora.
  const report = useMutation({
    mutationFn: async (closed: CycleDto | null) => {
      const [current, figures] = await Promise.all([
        closed ?? purchasingApi.cycle(cycle.id),
        resultsApi.cycle(cycle.id),
      ]);
      await downloadXlsx(
        `Relatorio ${current.name}`,
        cycleReport(current, figures, base),
        organization,
      );
    },
  });
  const downloadReport = () =>
    report.mutate(null, { onError: (error) => notify(error.message, 'error') });
  const close = useMutation({
    mutationFn: () => purchasingApi.close(cycle.id),
    onSuccess: async (closed) => {
      await refresh();
      try {
        await report.mutateAsync(closed);
        notify('Lista fechada.');
      } catch {
        notify('Lista fechada, mas a planilha falhou. Baixe pelo menu Ações.', 'error');
      }
    },
    onError: (error) => notify(error.message, 'error'),
  });

  const covered = cycle.rows.reduce((sum, row) => sum + Math.max(0, row.needed - row.missing), 0);

  const askToClose = async () => {
    const sure = await ask({
      title: 'Fechar a lista?',
      text: 'O que faltar volta a ficar livre para a próxima, e esta não muda mais.',
      confirm: 'Fechar lista',
    });
    if (sure) close.mutate();
  };
  // No cabeçalho, para o primeiro produto continuar aparecendo cedo no celular.
  const actions = (
    <Actions
      actions={[
        // No desktop, os pedidos e as compras são abas.
        { label: 'Pedidos na lista', phoneOnly: true, onSelect: () => setPanel('orderList') },
        { label: 'Compras feitas', phoneOnly: true, onSelect: () => setPanel('purchaseList') },
        open &&
          cycle.rows.some(LIST_FILTERS.missing.match) && {
            label: 'Registrar várias compras',
            onSelect: () => setPanel('batch'),
          },
        open && { label: 'Comprar outro produto', onSelect: () => setPanel('other') },
        // Fechada, a lista tem o relatório, que já traz os produtos.
        open && {
          label: 'Exportar planilha',
          onSelect: () => void downloadXlsx(cycle.name, cycleList(cycle, base), organization),
        },
        !open && {
          label: 'Baixar relatório',
          disabled: report.isPending,
          onSelect: downloadReport,
        },
        { label: 'Imprimir', onSelect: () => window.print() },
        { label: 'Compartilhar', onSelect: () => setPanel('share') },
        open && { label: 'Despesa', disabled: !result.data, onSelect: () => setPanel('expense') },
        open &&
          base !== 'USD' && { label: 'Troca de câmbio', onSelect: () => setPanel('exchange') },
        open && {
          label: 'Fechar lista',
          disabled: close.isPending,
          onSelect: () => void askToClose(),
        },
      ]}
    />
  );

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={cycle.name}
          // No celular, um nome longo não pode empurrar o primeiro produto (DESIGN §4).
          oneLine
          back={{ href: '/compras', label: 'Compras' }}
          description={open ? 'Lista aberta' : 'Lista fechada'}
          actions={actions}
        />

        {/* Os produtos à esquerda; à direita, o andamento e o resultado da lista. */}
        <div className="grid items-start gap-3 md:gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[auto_1fr]">
          <Progress cycle={cycle} covered={covered} amount={amount} />
          <section
            aria-label="Conteúdo da lista"
            className="glass pane min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1"
          >
            {/* No celular, os pedidos e as compras ficam no menu Ações. */}
            <StageTabs
              label="Ver"
              className="mb-3 max-md:hidden"
              tabs={VIEW_ORDER.map((value) => ({ value, label: VIEWS[value] }))}
              value={view}
              onChange={setView}
            />
            <TabPanel index={VIEW_ORDER.indexOf(view)}>
              {view === 'orders' ? <CycleOrders orders={cycle.orders} amount={amount} /> : null}
              {view === 'purchases' ? (
                <CyclePurchases cycle={cycle} amount={amount} onFix={fix} />
              ) : null}

              <div className={view === 'products' ? '' : 'hidden'}>
                <div className="flex flex-col gap-2">
                  <div className="flex flex-col gap-2 md:flex-row-reverse md:items-center md:justify-between">
                    <SearchField
                      ref={searchRef}
                      label="Produto, SKU ou cliente"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                    <FilterTabs
                      soft
                      label="Situação"
                      value={filter}
                      onChange={(value) =>
                        set('filtro', value === fallback ? '' : LIST_FILTERS[value].slug || 'falta')
                      }
                      options={filterTabs(inCategory, filter)}
                    />
                  </div>
                  {open && cycle.ordersOutside > 0 ? (
                    // No celular, uma linha só: o primeiro produto precisa aparecer cedo.
                    <div className="flex items-center justify-between gap-2 rounded-md bg-accent-subtle pr-1 pl-3 md:px-4 md:py-3">
                      <p className="min-w-0 text-[13px] leading-4 md:text-[14px] md:leading-5">
                        {cycle.ordersOutside === 1
                          ? '1 pedido esperando fora desta lista.'
                          : `${cycle.ordersOutside} pedidos esperando fora desta lista.`}
                      </p>
                      <Button
                        size="sm"
                        aria-label="Adicionar pedidos"
                        onClick={() => setPanel('orders')}
                      >
                        Adicionar<span className="max-md:hidden"> pedidos</span>
                      </Button>
                    </div>
                  ) : null}
                  {categories.length > 1 ? (
                    <StageTabs
                      soft
                      label="Categoria"
                      tabs={[ALL, ...categories].map((name) => ({ value: name, label: name }))}
                      value={category}
                      onChange={(value) => set('categoria', value === ALL ? '' : value)}
                    />
                  ) : null}
                </div>
                {categories.length > 1 && visible.length > 0 ? (
                  // No celular, em "Todas", o cabeçalho já diz quanto falta gastar.
                  <div className={category === ALL ? 'max-md:hidden' : ''}>
                    <TabTotal value={toSpend > 0n ? `≈ ${amount(String(toSpend))}` : undefined}>
                      {toSpend > 0n ? <span>a gastar</span> : null}
                      <span>
                        {visible.length} {visible.length === 1 ? 'produto' : 'produtos'}
                      </span>
                    </TabTotal>
                  </div>
                ) : null}

                <TabPanel index={FILTER_ORDER.indexOf(filter)}>
                  {visible.length === 0 ? (
                    <EmptyState>
                      {cycle.rows.length === 0 ? (
                        'Esta lista não tem produtos.'
                      ) : filter === 'missing' && !term ? (
                        'Não falta comprar nada nesta lista.'
                      ) : (
                        <>
                          <p>Nenhum produto com esses filtros.</p>
                          <Button
                            className="mt-3"
                            onClick={() => {
                              setSearch('');
                              set('filtro', 'todos');
                            }}
                          >
                            Ver todos
                          </Button>
                        </>
                      )}
                    </EmptyState>
                  ) : (
                    <>
                      <ul className="row-list md:mt-2">
                        {visible.map((row) => (
                          <li key={row.productId}>
                            <ProductLine
                              row={row}
                              category={
                                categories.length > 1 && category === ALL ? categoryOf(row) : null
                              }
                              amount={amount}
                              onOpen={() => setPanel({ productId: row.productId })}
                            />
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </TabPanel>
              </div>
            </TabPanel>
          </section>
          <div className="min-w-0 lg:col-start-2">
            <CycleResultSection cycleId={cycle.id} base={base} open={open} />
          </div>
        </div>
      </div>

      <PrintList cycle={cycle} amount={amount} />

      {selected ? (
        <ProductSheet
          key={selected.productId}
          cycle={cycle}
          row={selected}
          base={base}
          fixing={typeof panel === 'object' ? panel?.purchaseId : undefined}
          onClose={() => setPanel(null)}
        />
      ) : null}
      {panel === 'batch' ? (
        <BatchPurchaseSheet cycle={cycle} base={base} onClose={() => setPanel(null)} />
      ) : null}
      {panel === 'share' ? (
        <ShareSheet
          title="Compartilhar a lista"
          text={missingText(cycle)}
          phone={null}
          onClose={() => setPanel(null)}
        />
      ) : null}
      {panel === 'expense' && result.data ? (
        <ExpenseSheet
          cycleId={cycle.id}
          base={base}
          rates={result.data.suggestedRates}
          listRate={result.data.listRate}
          onClose={() => setPanel(null)}
        />
      ) : null}
      {panel === 'exchange' ? (
        <ExchangeSheet cycleId={cycle.id} base={base} onClose={() => setPanel(null)} />
      ) : null}
      {panel === 'orderList' ? (
        <Sheet open title="Pedidos na lista" onClose={() => setPanel(null)}>
          <CycleOrders orders={cycle.orders} amount={amount} />
        </Sheet>
      ) : null}
      {panel === 'purchaseList' ? (
        <Sheet open title="Compras feitas" onClose={() => setPanel(null)}>
          <CyclePurchases cycle={cycle} amount={amount} onFix={fix} />
        </Sheet>
      ) : null}
      {panel === 'orders' ? <AddOrders cycleId={cycle.id} onClose={() => setPanel(null)} /> : null}
      {panel === 'other' ? (
        <ProductPurchaseSheet
          cycleId={cycle.id}
          base={base}
          rates={cycle.suggestedRates}
          listRate={cycle.listRate}
          onClose={() => setPanel(null)}
        />
      ) : null}
    </>
  );
}

/** O andamento da lista: o que falta comprar ou, depois de fechada, o que foi gasto. */
function Progress({
  cycle,
  covered,
  amount,
}: {
  cycle: CycleDto;
  covered: number;
  amount: (minor: string) => string;
}) {
  const open = cycle.status === 'open';
  const facts: [string, string][] = open
    ? [
        ['Falta gastar', `≈ ${amount(cycle.remainingEstimateMinor)}`],
        ['Gasto', amount(cycle.spentMinor)],
      ]
    : [];
  if (cycle.productsWithoutEstimate > 0) {
    facts.push(['Sem estimativa', `${cycle.productsWithoutEstimate} prod.`]);
  }
  return (
    // No celular, duas linhas: o primeiro produto precisa começar antes da metade da tela (DESIGN §4).
    <section
      aria-label="Andamento"
      className="glass pane hero flex min-w-0 flex-wrap items-end justify-between gap-x-6 gap-y-2.5 md:flex-col md:flex-nowrap md:items-stretch md:gap-y-0 lg:col-start-2"
    >
      <div>
        <p className="text-[13px] text-text-muted">{open ? 'Falta comprar' : 'Gasto na lista'}</p>
        <p className="font-display text-[24px] font-medium leading-7 md:text-[30px] md:leading-10">
          <Figure
            text={
              open
                ? `${cycle.missingUnits} ${cycle.missingUnits === 1 ? 'unidade' : 'unidades'}`
                : amount(cycle.spentMinor)
            }
          />
        </p>
      </div>
      {cycle.neededUnits > 0 ? (
        <div className="flex items-center gap-3 max-md:order-last max-md:basis-full md:mt-2 md:block">
          <progress
            aria-label={`${covered} de ${cycle.neededUnits} unidades compradas`}
            className="cycle-progress min-w-0"
            max={cycle.neededUnits}
            value={covered}
          />
          <p className="shrink-0 text-xs text-text-muted md:mt-1.5">
            {covered} de {cycle.neededUnits} compradas
          </p>
        </div>
      ) : null}
      {facts.length > 0 ? (
        <dl className="flex flex-wrap gap-x-6 gap-y-2 text-[13px] md:mt-3">
          {facts.map(([label, value]) => (
            // No celular, o gasto fica só em "Resultado da lista", logo abaixo.
            <div key={label} className={label === 'Gasto' ? 'max-md:hidden' : undefined}>
              <dt className="text-xs text-text-muted">{label}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </section>
  );
}

function ProductLine({
  row,
  category,
  amount,
  onOpen,
}: {
  row: CycleRowDto;
  /** Mostrada na linha quando a lista mistura categorias. */
  category: string | null;
  amount: (minor: string) => string;
  onOpen: () => void;
}) {
  const waiting = waitingFor(row);
  const toSpend = row.missing > 0 && !row.unavailable;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-14 w-full items-center gap-3 py-2 text-left"
    >
      <Tile
        state={row.unavailable ? 'unavailable' : row.missing === 0 ? 'done' : 'pending'}
        count={row.missing}
        label={
          row.unavailable
            ? 'Indisponível'
            : row.missing === 0
              ? 'Comprado'
              : `Faltam ${row.missing}`
        }
      />
      <ProductPhoto product={row} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[15px] font-semibold leading-5 md:text-[14px]">
          {row.name}
        </span>
        <span className="block truncate text-xs text-text-muted">
          {[category, waiting || STATE_LABELS[row.state]].filter(Boolean).join(' · ')}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1 lg:flex-row lg:items-center lg:gap-6">
        {row.needed > 0 ? (
          <Units
            label="Unidades compradas"
            filled={row.needed - row.missing}
            total={row.needed}
            unavailable={row.unavailable}
          />
        ) : (
          <span className="text-xs text-text-muted">{row.bought} de sobra</span>
        )}
        <span className="text-right text-[13px] lg:w-32">
          {toSpend ? (
            <span className="block font-semibold">
              {row.remainingEstimateMinor === null
                ? 'sem estimativa'
                : `≈ ${amount(row.remainingEstimateMinor)}`}
              <span className="ml-1 text-xs font-normal text-text-muted">a gastar</span>
            </span>
          ) : null}
          {row.spentMinor === '0' ? null : (
            <span className={toSpend ? 'block text-xs text-text-muted' : 'block font-semibold'}>
              {amount(row.spentMinor)}
              <span className="ml-1 text-xs font-normal text-text-muted">gasto</span>
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

function AddOrders({ cycleId, onClose }: { cycleId: string; onClose: () => void }) {
  const notify = useToast();
  const refresh = useRefreshPurchasing();
  const proposal = useQuery({
    queryKey: PROPOSAL_KEY,
    queryFn: purchasingApi.proposal,
    staleTime: 0,
  });
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const chosen = (proposal.data?.orders ?? [])
    .map((order) => order.orderId)
    .filter((id) => !excluded.has(id));
  const add = useMutation({
    mutationFn: () => purchasingApi.addOrders(cycleId, chosen),
    onSuccess: async () => {
      await refresh();
      notify('Pedidos adicionados à lista.');
      onClose();
    },
  });
  return (
    <Sheet
      open
      title="Adicionar pedidos"
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          disabled={add.isPending || chosen.length === 0}
          onClick={() => add.mutate()}
        >
          Adicionar {chosen.length}
        </Button>
      }
    >
      {proposal.data ? (
        <OrderPicker
          orders={proposal.data.orders}
          excluded={excluded}
          onToggle={(id) => setExcluded((current) => toggled(current, id))}
        />
      ) : (
        <QueryState error={proposal.error} onRetry={() => proposal.refetch()} />
      )}
      <FormError message={add.error?.message} />
    </Sheet>
  );
}

/** A ficha pelo endereço: o número na loja ou o id dos links antigos. */
export function CyclePage({ param }: { param: string }) {
  return (
    <RecordAddress kind="cycle" param={param}>
      {(id) => <CycleScreen key={id} id={id} />}
    </RecordAddress>
  );
}
