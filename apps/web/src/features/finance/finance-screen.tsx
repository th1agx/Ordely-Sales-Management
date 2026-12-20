'use client';

import { type FinanceDto } from '@ordely/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader, Panel } from '@/components/page-header';
import { Button, buttonClass } from '@/components/ui/button';
import { TabPanel } from '@/components/ui/tab-panel';
import { Initials } from '@/components/ui/initials';
import { KeyFigures } from '@/components/ui/key-figures';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { Pagination, useClientPages } from '@/components/ui/pagination';
import { PageSkeleton } from '@/components/ui/loading';
import { Select } from '@/components/ui/select';
import { currentMonth, monthName, recentMonths } from '@/features/dashboard/months';
import { amountIn } from '@/features/orders/labels';
import { useSession } from '@/features/session/session-gate';
import { QueryState } from '@/features/settings/section';
import { downloadXlsx } from '@/lib/xlsx';
import { formatShortDate } from '@/lib/format';
import { messages } from '@/messages/pt-BR';
import { financeOf } from './queries';
import { financeReport, receivablesReport } from './report';
import { ENTRY_LABELS, FILTERS, type FinanceFilter, entryDetail } from './labels';

const MONTHS = 24;
/** Itens por página de cada lista; a planilha leva todos. */
const MOVEMENTS_PAGE = 15;
const RECEIVABLES_PAGE = 8;

export function FinanceScreen() {
  const [month, setMonth] = useState(() => currentMonth());
  const finance = useQuery({
    ...financeOf(month),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title={messages.nav.finance}
        fullActions
        actions={
          <>
            <Link href="/compras/despesas" className={buttonClass()}>
              Despesas gerais
            </Link>
            <Select
              label="Mês do financeiro"
              className="w-52! rounded-full!"
              value={month}
              options={recentMonths(MONTHS).map((value) => ({ value, label: monthName(value) }))}
              onChange={setMonth}
            />
            {finance.data && finance.data.entries.length > 0 ? (
              <ExportMonth data={finance.data} />
            ) : null}
          </>
        }
      >
        {finance.data ? <Totals data={finance.data} /> : null}
      </PageHeader>
      {!finance.data ? (
        finance.error ? (
          <QueryState error={finance.error} onRetry={() => finance.refetch()} />
        ) : (
          <PageSkeleton />
        )
      ) : (
        // A chave recomeça a paginação e o filtro quando o mês muda.
        <Finance key={finance.data.month} data={finance.data} />
      )}
    </>
  );
}

/** Baixa os movimentos do mês; ao apontar ou focar, o botão diz de que mês se trata. */
function ExportMonth({ data }: { data: FinanceDto }) {
  const { organization } = useSession();
  return (
    <Button
      variant="primary"
      className="group"
      onClick={() =>
        void downloadXlsx(
          `Financeiro ${monthName(data.month)}`,
          financeReport(data, organization.baseCurrency),
          organization,
        )
      }
    >
      {/* Os dois textos ocupam o mesmo lugar: a largura não muda na troca. */}
      <span className="grid *:col-start-1 *:row-start-1 *:transition-opacity">
        <span className="group-hover:opacity-0 group-focus-visible:opacity-0">
          Exportar movimentos
        </span>
        <span
          aria-hidden
          className="opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          Exportar {monthName(data.month).split(' ')[0]}
        </span>
      </span>
    </Button>
  );
}

function Totals({ data }: { data: FinanceDto }) {
  const amount = amountIn(useSession().organization.baseCurrency);
  return (
    <KeyFigures
      figures={[
        { label: 'A receber', value: amount(data.receivableMinor) },
        { label: 'Entradas no mês', value: amount(data.inflowMinor) },
        { label: 'Saídas no mês', value: amount(data.outflowMinor) },
        { label: 'Entradas menos saídas', value: amount(data.netMinor) },
      ]}
    />
  );
}

function Finance({ data }: { data: FinanceDto }) {
  const { organization } = useSession();
  const base = organization.baseCurrency;
  const amount = amountIn(base);

  return (
    <>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px] xl:grid-rows-[auto_1fr]">
        <div className="order-2 min-w-0 xl:order-1">
          <Movements data={data} base={base} />
        </div>
        <div className="order-1 min-w-0 xl:order-2 xl:row-span-2">
          <Receivables data={data} base={base} />
        </div>
        <div className="order-3 min-w-0">
          <Panel title="No mês" label="Composição do mês">
            <dl className="divide-y divide-border">
              {(
                [
                  ['Recebido de pedidos', data.receivedMinor],
                  ['Retido de cancelados', data.retainedMinor],
                  ['Compras', data.purchasesMinor],
                  ['Despesas', data.expensesMinor],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-3 py-3">
                  <dt className="text-[13px] text-text-muted">{label}</dt>
                  <dd className="font-mono text-[15px]">{amount(value)}</dd>
                </div>
              ))}
            </dl>
            <p className="py-2 text-xs text-text-muted">
              É movimento de dinheiro, não lucro: uma compra pesa no mês em que foi feita.
            </p>
          </Panel>
        </div>
      </div>
    </>
  );
}

function Movements({ data, base }: { data: FinanceDto; base: string }) {
  const amount = amountIn(base);
  const [filter, setFilter] = useState<FinanceFilter>('all');
  const entries = data.entries.filter(FILTERS[filter]);
  const { visible, pagination } = useClientPages(entries, MOVEMENTS_PAGE, filter);

  return (
    <Panel title="Movimentos do mês">
      {data.entries.length === 0 ? (
        <p className="py-4 text-text-muted">Nenhum dinheiro entrou ou saiu neste mês.</p>
      ) : (
        <>
          <FilterTabs
            label="Filtrar movimentos"
            value={filter}
            onChange={setFilter}
            options={(
              [
                ['all', 'Todos'],
                ['in', 'Entradas'],
                ['out', 'Saídas'],
              ] as const
            ).map(([value, label]) => ({
              value,
              label,
              count: data.entries.filter(FILTERS[value]).length,
            }))}
          />
          <TabPanel index={['all', 'in', 'out'].indexOf(filter)}>
            <ul aria-label="Movimentos" className="row-list mt-3">
              {visible.map((entry) => {
                const content = (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{entry.title}</span>
                      <span className="block truncate text-xs text-text-muted">
                        {formatShortDate(new Date(`${entry.date}T12:00:00Z`))} ·{' '}
                        {ENTRY_LABELS[entry.kind]} · {entryDetail(entry)}
                      </span>
                      {entry.transactionId ? (
                        <span className="block truncate font-mono text-xs text-text-muted">
                          Transação {entry.transactionId}
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 text-right font-mono text-[13px]">
                      <span className={entry.amountMinor.startsWith('-') ? '' : 'text-success'}>
                        {entry.amountMinor.startsWith('-') ? '' : '+'}
                        {amount(entry.amountMinor)}
                      </span>
                      {entry.foreign ? (
                        <span className="block text-xs text-text-muted">
                          {amountIn(entry.foreign.currency)(entry.foreign.amountMinor)}
                        </span>
                      ) : null}
                    </span>
                  </>
                );
                const href = entry.orderId
                  ? `/pedidos/${entry.orderNumber}`
                  : entry.cycleId
                    ? `/compras/${entry.cycleId}`
                    : null;
                const row = 'flex min-h-14 items-center gap-3 py-2';
                return (
                  <li key={entry.id}>
                    {href ? (
                      <Link href={href} className={row}>
                        {content}
                      </Link>
                    ) : (
                      <div className={row}>{content}</div>
                    )}
                  </li>
                );
              })}
            </ul>
            {entries.length === 0 ? (
              <p className="py-4 text-text-muted">Nada neste filtro.</p>
            ) : null}
          </TabPanel>
          <Pagination label="movimentos" {...pagination} />
        </>
      )}
    </Panel>
  );
}

function Receivables({ data, base }: { data: FinanceDto; base: string }) {
  const { organization } = useSession();
  const amount = amountIn(base);
  const { visible, pagination } = useClientPages(data.receivables, RECEIVABLES_PAGE);

  return (
    <Panel
      title="A receber por cliente"
      action={
        data.receivables.length > 0 ? (
          <Button
            size="sm"
            onClick={() =>
              void downloadXlsx('A receber', receivablesReport(data, base), organization)
            }
          >
            Exportar a receber
          </Button>
        ) : null
      }
    >
      {data.receivables.length === 0 ? (
        <p className="py-4 text-text-muted">Ninguém está devendo.</p>
      ) : (
        <ul className="row-list">
          {visible.map((row) => (
            <li key={row.customerId}>
              <Link
                href={`/pedidos?cliente=${row.customerId}&filtro=saldo`}
                className="flex min-h-16 items-center gap-3 py-2 hover:text-accent-text"
              >
                <Initials name={row.customerName} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{row.customerName}</span>
                  <span className="block text-xs text-text-muted">
                    {row.orders} {row.orders === 1 ? 'pedido' : 'pedidos'}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-[13px]">{amount(row.balanceMinor)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination label="clientes que devem" {...pagination} />
    </Panel>
  );
}
