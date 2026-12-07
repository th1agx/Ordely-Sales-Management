'use client';

import type { CycleDto, CycleRowDto } from '@ordely/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { EmptyState, Summary } from '@/components/page-header';
import { Actions } from '@/components/ui/actions';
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
import { downloadCsv } from '@/lib/csv';
import { downloadXlsx } from '@/lib/xlsx';
import { PROPOSAL_KEY, cycleKey, purchasingApi } from './api';
import { BatchPurchaseSheet } from './batch-sheet';
import { cycleCsv } from './csv';
import { CycleOrders, CyclePurchases } from './cycle-tables';
import {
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
import { cycleReport } from './report';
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
  const ordersTotal = cycle.orders.reduce((sum, order) => sum + BigInt(order.totalMinor), 0n);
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
      downloadXlsx(`Relatorio ${current.name}`, cycleReport(current, figures, base));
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
        { label: 'Exportar CSV', onSelect: () => downloadCsv(cycle.name, cycleCsv(cycle, base)) },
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
        <Summary
          title={cycle.name}
          // No celular, um nome longo não pode empurrar o primeiro produto (DESIGN §4).
          oneLine
          back={{ href: '/compras', label: 'Compras' }}
          aside={
            <>
              {/* No desktop, o que mais há na lista; no celular, pelo menu. */}
              <StageTabs
                inline
                label="Ver"
                className="max-md:hidden"
                tabs={(Object.keys(VIEWS) as View[]).map((value) => ({
                  value,
                  label: VIEWS[value],
                }))}
                value={view}
                onChange={setView}
              />
              {actions}
            </>
          }
          description={open ? 'Lista aberta' : 'Lista fechada'}
          figure={cycle.missingUnits}
          caption={cycle.missingUnits === 1 ? 'unidade falta' : 'unidades faltam'}
          stats={[
            { label: 'Gasto', value: amount(cycle.spentMinor) },
            { label: 'Falta gastar', value: `≈ ${amount(cycle.remainingEstimateMinor)}` },
            {
              label: 'Sem estimativa',
              value: `${cycle.productsWithoutEstimate} prod.`,
              // Em zero, não ocupa espaço no celular.
              wide: cycle.productsWithoutEstimate === 0,
            },
            { label: 'Pedidos na lista', value: amount(String(ordersTotal)), wide: true },
            {
              label: 'Despesas',
              value: result.data ? amount(result.data.expensesMinor) : '–',
              wide: true,
            },
          ]}
        >
          {cycle.neededUnits > 0 ? (
            <progress
              aria-label={`${covered} de ${cycle.neededUnits} unidades compradas`}
              className="cycle-progress mt-2.5 md:mt-4"
              max={cycle.neededUnits}
              value={covered}
            />
          ) : null}
        </Summary>

        {view === 'orders' ? <CycleOrders orders={cycle.orders} amount={amount} /> : null}
        {view === 'purchases' ? <CyclePurchases cycle={cycle} amount={amount} onFix={fix} /> : null}

        <div className={view === 'products' ? '' : 'hidden'}>
          <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-4">
              <div className="min-w-0 flex-1">
                <SearchField
                  full
                  ref={searchRef}
                  label="Produto, SKU ou cliente"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <FilterTabs
                label="Situação"
                value={filter}
                onChange={(value) =>
                  set('filtro', value === fallback ? '' : LIST_FILTERS[value].slug || 'falta')
                }
                options={(Object.keys(LIST_FILTERS) as ListFilter[]).map((value) => ({
                  value,
                  label: LIST_FILTERS[value].label,
                  count: inCategory.filter(LIST_FILTERS[value].match).length,
                }))}
              />
            </div>
            {open && cycle.ordersOutside > 0 ? (
              // No celular, uma linha só: o primeiro produto precisa aparecer cedo.
              <div className="flex items-center justify-between gap-2 rounded-md bg-accent-subtle py-1 pr-1 pl-3 md:px-4 md:py-3">
                <p className="min-w-0 text-[13px] leading-4 md:text-[14px] md:leading-5">
                  {cycle.ordersOutside === 1
                    ? '1 pedido esperando fora desta lista.'
                    : `${cycle.ordersOutside} pedidos esperando fora desta lista.`}
                </p>
                <Button size="sm" aria-label="Adicionar pedidos" onClick={() => setPanel('orders')}>
                  Adicionar<span className="max-md:hidden"> pedidos</span>
                </Button>
              </div>
            ) : null}
            {categories.length > 1 ? (
              <StageTabs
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
              {/* Os valores da linha não têm rótulo próprio: o cabeçalho diz o que é cada um. */}
              <div
                aria-hidden
                className="mt-2 hidden justify-end gap-6 pb-1.5 text-xs text-text-muted lg:flex"
              >
                <span className="w-28 text-right">Falta gastar</span>
                <span className="hidden w-28 text-right xl:block">Gasto</span>
              </div>
              <ul className="mt-1 mb-4 border-t border-border lg:mt-0">
                {visible.map((row) => (
                  <li key={row.productId} className="border-b border-border">
                    <ProductLine
                      row={row}
                      category={categories.length > 1 && category === ALL ? categoryOf(row) : null}
                      amount={amount}
                      onOpen={() => setPanel({ productId: row.productId })}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <CycleResultSection cycleId={cycle.id} base={base} open={open} />
      </div>

      <PrintList cycle={cycle} />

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
  return (
    <button
      type="button"
      onClick={onOpen}
      className="-mx-2 flex min-h-16 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2.5 text-left -outline-offset-2 hover:bg-surface-subtle"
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
        <span className="text-right font-mono text-xs lg:w-28">
          {row.missing > 0 && !row.unavailable ? (
            <>
              <span className="sr-only">Falta gastar: </span>
              {row.remainingEstimateMinor === null
                ? 'sem estimativa'
                : `≈ ${amount(row.remainingEstimateMinor)}`}
            </>
          ) : null}
        </span>
        <span className="hidden w-28 text-right font-mono text-xs xl:block">
          {row.spentMinor === '0' ? null : (
            <>
              <span className="sr-only">Gasto: </span>
              {amount(row.spentMinor)}
            </>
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
