'use client';

import type { LeftoverDto, LeftoverListDto } from '@ordely/contracts';
import type { CurrencyCode } from '@ordely/domain';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { EmptyState, PageHeader, Summary } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { TabPanel } from '@/components/ui/tab-panel';
import { useConfirm } from '@/components/ui/confirm';
import { Field, FieldLabel, Input, SearchField } from '@/components/ui/field';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { Pagination, useClientPages } from '@/components/ui/pagination';
import { QuantityStepper } from '@/components/ui/quantity-stepper';
import { Select } from '@/components/ui/select';
import { PageSkeleton } from '@/components/ui/loading';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { amountIn, asCurrency } from '@/features/orders/labels';
import { LEFTOVERS_KEY, purchasingApi } from '@/features/purchasing/api';
import { ProductPurchaseSheet } from '@/features/purchasing/purchase-sheet';
import { useRefreshPurchasing } from '@/features/purchasing/refresh';
import { useSession } from '@/features/session/session-gate';
import { QueryState } from '@/features/settings/section';
import { formatDate, normalizeForSearch } from '@/lib/format';
import { messages } from '@/messages/pt-BR';
import {
  STOCK_FILTERS,
  type StockFilter,
  type StockRow,
  type StockSort,
  sortStock,
  stockRows,
} from './stock-logic';

const PAGE = 20;

/** O que está em mãos: sobras e unidades que esperam entrega (PRODUCT §6.6). */
export function StockScreen() {
  const { organization } = useSession();
  const stock = useQuery({
    queryKey: LEFTOVERS_KEY,
    queryFn: purchasingApi.leftovers,
    staleTime: 0,
  });
  if (stock.data) {
    return <Stock data={stock.data} base={asCurrency(organization.baseCurrency)} />;
  }
  return stock.error ? (
    <QueryState error={stock.error} onRetry={() => stock.refetch()} />
  ) : (
    <PageSkeleton />
  );
}

function Stock({ data, base }: { data: LeftoverListDto; base: CurrencyCode }) {
  const [filter, setFilter] = useState<StockFilter>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<StockSort>('waiting');
  const [buying, setBuying] = useState(false);
  const [losing, setLosing] = useState<LeftoverDto>();
  const rows = stockRows(data);
  const term = normalizeForSearch(search);
  const found = rows.filter((row) => normalizeForSearch(`${row.name} ${row.sku}`).includes(term));
  const shown = sortStock(found.filter(STOCK_FILTERS[filter]), sort);
  const { visible, pagination } = useClientPages(shown, PAGE, `${filter}|${term}|${sort}`);
  const surplus = data.items.reduce((sum, item) => sum + item.available, 0);
  const waiting = data.toDeliver.reduce((sum, item) => sum + item.quantity, 0);
  const total = surplus + waiting;
  const surplusCost = data.items.reduce((sum, item) => sum + BigInt(item.costMinor), 0n);

  return (
    <>
      {rows.length === 0 ? (
        <PageHeader
          title={messages.nav.stock}
          description="O que está disponível e o que falta entregar"
        />
      ) : (
        <Summary
          title={messages.nav.stock}
          aside={
            <Button variant="primary" onClick={() => setBuying(true)}>
              Compra avulsa
            </Button>
          }
          figure={total}
          caption={total === 1 ? 'unidade em mãos' : 'unidades em mãos'}
          stats={[
            { label: 'Sobras', value: surplus },
            { label: 'Para entregar', value: waiting },
            { label: 'Parado em sobras', value: amountIn(base)(surplusCost) },
          ]}
        />
      )}
      {rows.length === 0 ? (
        <EmptyState>
          <h2 className="font-display text-[17px] font-semibold text-text">
            Nenhum produto em mãos
          </h2>
          <p className="mx-auto mt-2 max-w-[52ch] text-[13px] leading-5">
            Compras avulsas, sobras e unidades aguardando entrega aparecem aqui conforme você
            registra a operação.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <Button variant="primary" onClick={() => setBuying(true)}>
              Registrar compra avulsa
            </Button>
            <Link
              href="/compras"
              className="text-[13px] font-medium text-accent-text hover:underline"
            >
              Ver listas de compras
            </Link>
          </div>
        </EmptyState>
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-2 lg:flex-row-reverse lg:items-center lg:justify-between">
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
              <SearchField
                label="Buscar produto ou SKU"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <Select
                label="Ordenar"
                className="rounded-full! sm:w-52!"
                value={sort}
                options={[
                  { value: 'waiting', label: 'Quem espera primeiro' },
                  { value: 'name', label: 'Nome' },
                  { value: 'onHand', label: 'Mais unidades' },
                  { value: 'cost', label: 'Maior custo parado' },
                ]}
                onChange={setSort}
              />
            </div>
            <FilterTabs
              label="Filtrar estoque"
              value={filter}
              onChange={setFilter}
              options={(
                [
                  ['all', 'Todos'],
                  ['surplus', 'Disponíveis'],
                  ['delivery', 'Para entregar'],
                ] as const
              ).map(([value, label]) => ({
                value,
                label,
                count: found.filter(STOCK_FILTERS[value]).length,
              }))}
            />
          </div>
          <TabPanel index={['all', 'surplus', 'delivery'].indexOf(filter)}>
            {shown.length === 0 ? (
              <EmptyState>Nenhum produto com esses filtros.</EmptyState>
            ) : (
              <table className="glass rows cards w-full text-left">
                <caption className="sr-only">Produtos em estoque</caption>
                {/* O rótulo vai junto de cada número: o cabeçalho fica só para o leitor de tela. */}
                <thead className="sr-only">
                  <tr>
                    <th scope="col" className="w-full py-2.5 pr-3 font-medium lg:w-1/3">
                      Produto
                    </th>
                    <th
                      scope="col"
                      className="w-20 whitespace-nowrap px-3 py-2.5 text-right font-medium"
                    >
                      Em mãos
                    </th>
                    <th
                      scope="col"
                      className="hidden w-20 whitespace-nowrap px-3 py-2.5 text-right font-medium md:table-cell"
                    >
                      Sobra
                    </th>
                    <th
                      scope="col"
                      className="hidden w-24 whitespace-nowrap px-3 py-2.5 text-right font-medium lg:table-cell"
                    >
                      Entregar
                    </th>
                    <th
                      scope="col"
                      className="hidden w-32 whitespace-nowrap px-3 py-2.5 text-right font-medium xl:table-cell"
                    >
                      Custo parado
                    </th>
                    <th scope="col" className="hidden px-3 py-2.5 font-medium lg:table-cell">
                      Aguardam entrega
                    </th>
                    <th scope="col" className="py-2.5">
                      <span className="sr-only">Ações</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => (
                    <Product key={row.productId} row={row} base={base} onWriteOff={setLosing} />
                  ))}
                </tbody>
              </table>
            )}
          </TabPanel>
          <Pagination label="produtos em estoque" {...pagination} />
        </>
      )}
      {buying ? (
        <ProductPurchaseSheet
          cycleId={null}
          base={base}
          rates={data.suggestedRates}
          onClose={() => setBuying(false)}
        />
      ) : null}
      {losing ? <WriteOff item={losing} onClose={() => setLosing(undefined)} /> : null}
    </>
  );
}

/** "João #1, Maria #2" */
const waitingFor = (row: StockRow) =>
  row.delivery?.orders.map((order) => `${order.customerName} #${order.orderNumber}`).join(', ');

/** Uma linha por produto; as compras que sobraram e os pedidos se abrem logo abaixo. */
/** Um número com o nome dele embaixo, no lugar de uma coluna com título. */
function Amount({ value, label }: { value: number | string; label: string }) {
  return (
    <>
      <span className="block font-mono text-[18px] font-semibold">{value}</span>
      <span aria-hidden className="block text-xs text-text-muted">
        {label}
      </span>
    </>
  );
}

function Product({
  row,
  base,
  onWriteOff,
}: {
  row: StockRow;
  base: CurrencyCode;
  onWriteOff: (item: LeftoverDto) => void;
}) {
  const [open, setOpen] = useState(false);
  const notify = useToast();
  const refresh = useRefreshPurchasing();
  const allocate = useMutation({
    mutationFn: purchasingApi.allocateLeftovers,
    onSuccess: async () => {
      await refresh();
      notify('Sobra alocada aos pedidos mais antigos.');
    },
    onError: (error) => notify(error.message, 'error'),
  });
  const { surplus, delivery } = row;
  const detailsId = `estoque-${row.productId}`;

  const actions = surplus ? (
    <>
      {surplus.pending > 0 ? (
        <Button
          size="sm"
          variant="primary"
          disabled={allocate.isPending}
          onClick={() => allocate.mutate(row.productId)}
        >
          Alocar
        </Button>
      ) : null}
      <Button size="sm" onClick={() => onWriteOff(surplus)}>
        Dar baixa
      </Button>
    </>
  ) : null;

  return (
    <>
      <tr aria-label={row.name} className="h-20 text-[13px]">
        <th scope="row" className="w-full max-w-0 py-2.5 pr-3 font-normal lg:w-1/3">
          <span className="block truncate text-[15px] font-semibold">{row.name}</span>
          {/* Nas telas estreitas quebra de linha: cortado, o aviso perde o sentido. */}
          <span className="block text-xs text-text-muted lg:truncate">
            <span className="font-mono">{row.sku}</span>
            {/* Nas telas estreitas, as colunas escondidas viram esta linha. */}
            <span className="lg:hidden">
              {delivery ? ` · entregar ${delivery.quantity}` : ''}
              <span className="md:hidden">{surplus ? ` · sobra ${surplus.available}` : ''}</span>
            </span>
            {surplus && surplus.pending > 0 ? (
              <span className="text-warning">
                {' '}
                · {surplus.pending === 1 ? 'falta' : 'faltam'} {surplus.pending} em pedidos
              </span>
            ) : null}
          </span>
        </th>
        <td className="whitespace-nowrap px-3 text-right">
          <Amount value={row.onHand} label="em mãos" />
        </td>
        <td className="hidden whitespace-nowrap px-3 text-right md:table-cell">
          {surplus ? <Amount value={surplus.available} label="de sobra" /> : null}
        </td>
        <td className="hidden whitespace-nowrap px-3 text-right lg:table-cell">
          {delivery ? <Amount value={delivery.quantity} label="a entregar" /> : null}
        </td>
        <td className="hidden whitespace-nowrap px-3 text-right xl:table-cell">
          {surplus ? <Amount value={amountIn(base)(surplus.costMinor)} label="parado" /> : null}
        </td>
        <td className="hidden w-1/3 max-w-0 truncate px-3 lg:table-cell">
          {delivery ? (
            <>
              <span className="block text-xs text-text-muted">espera</span>
              <span className="block truncate font-medium text-accent-text">{waitingFor(row)}</span>
            </>
          ) : (
            <span className="font-medium text-success">Livre para vender</span>
          )}
        </td>
        <td>
          <span className="flex items-center justify-end gap-2">
            <span className="hidden gap-2 md:flex">{actions}</span>
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Detalhes de ${row.name}`}
              aria-expanded={open}
              aria-controls={detailsId}
              onClick={() => setOpen(!open)}
            >
              <ChevronDown size={16} aria-hidden className={open ? 'rotate-180' : ''} />
            </Button>
          </span>
        </td>
      </tr>
      {open ? <Details id={detailsId} row={row} actions={actions} /> : null}
    </>
  );
}

function Details({ id, row, actions }: { id: string; row: StockRow; actions: React.ReactNode }) {
  const ask = useConfirm();
  const notify = useToast();
  const refresh = useRefreshPurchasing();
  const remove = useMutation({
    mutationFn: purchasingApi.removePurchase,
    onSuccess: async () => {
      await refresh();
      notify('Compra excluída.');
    },
    onError: (error) => notify(error.message, 'error'),
  });
  const { surplus, delivery } = row;

  return (
    <tr id={id} aria-label={`Compras e pedidos de ${row.name}`} className="bg-surface-subtle">
      {/* Cobre também as colunas escondidas nas telas estreitas, que ficam sem largura. */}
      <td colSpan={7} className="px-3 py-3">
        <div className="grid gap-4 lg:grid-cols-2">
          {surplus ? (
            <div className="min-w-0">
              <h2 className="text-[13px] font-semibold">
                Sobra: {surplus.available} {surplus.available === 1 ? 'disponível' : 'disponíveis'}
              </h2>
              <ul className="row-list text-xs text-text-muted">
                {surplus.lines.map((line) => (
                  <li
                    key={line.purchaseId}
                    className="flex min-h-11 items-center justify-between gap-2 md:min-h-9"
                  >
                    <span>
                      {line.available} ×{' '}
                      {amountIn(line.unitCost.currency)(line.unitCost.amountMinor)} ·{' '}
                      {line.cycleName ?? 'compra avulsa'} ·{' '}
                      {formatDate(new Date(line.purchasedAt), new Date())}
                    </span>
                    {line.standalone ? (
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={remove.isPending}
                        onClick={async () => {
                          const sure = await ask({
                            title: 'Excluir esta compra avulsa?',
                            confirm: 'Excluir compra',
                          });
                          if (sure) remove.mutate(line.purchaseId);
                        }}
                      >
                        Excluir
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex gap-2 md:hidden">{actions}</div>
            </div>
          ) : null}
          {delivery ? (
            <div className="min-w-0">
              <h2 className="text-[13px] font-semibold">Para entregar: {delivery.quantity}</h2>
              <ul className="row-list">
                {delivery.orders.map((order) => (
                  <li key={order.orderId}>
                    <Link
                      href={`/pedidos/${order.orderNumber}`}
                      className="flex min-h-11 items-center justify-between gap-3 text-xs hover:text-accent-text md:min-h-9"
                    >
                      <span className="min-w-0 truncate">
                        {order.customerName} #{order.orderNumber}
                      </span>
                      <span className="shrink-0 font-mono text-text-muted">
                        {order.quantity} un.
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </td>
    </tr>
  );
}

function WriteOff({ item, onClose }: { item: LeftoverDto; onClose: () => void }) {
  const notify = useToast();
  const refresh = useRefreshPurchasing();
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string>();
  const writeOff = useMutation({
    mutationFn: () => purchasingApi.writeOff(item.productId, { quantity, reason }),
    onSuccess: async () => {
      await refresh();
      notify('Baixa registrada.');
      onClose();
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    const found = reason.trim() ? undefined : 'Diga o motivo da baixa.';
    setProblem(found);
    if (!found) writeOff.mutate();
  }
  return (
    <Sheet
      open
      title={`Dar baixa: ${item.name}`}
      onClose={onClose}
      footer={
        <Button type="submit" form="write-off" variant="destructive" disabled={writeOff.isPending}>
          Registrar baixa
        </Button>
      }
    >
      <form id="write-off" noValidate className="flex flex-col gap-4" onSubmit={submit}>
        <p className="text-text-muted">Para unidades perdidas ou estragadas. Reduz a sobra.</p>
        <div className="flex items-center justify-between gap-3">
          <FieldLabel required>Unidades perdidas</FieldLabel>
          <QuantityStepper
            label="Unidades perdidas"
            value={quantity}
            max={item.available}
            onChange={setQuantity}
          />
        </div>
        <Field label="Motivo" required>
          <Input
            maxLength={300}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
        <FormError message={problem ?? writeOff.error?.message} />
      </form>
    </Sheet>
  );
}
