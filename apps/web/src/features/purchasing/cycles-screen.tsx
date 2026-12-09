'use client';

import type { CycleSummaryDto } from '@ordely/contracts';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { EmptyState, PageHeader, Panel } from '@/components/page-header';
import { buttonClass } from '@/components/ui/button';
import { ListSkeleton, RecordList } from '@/components/ui/record-list';
import { amountIn } from '@/features/orders/labels';
import { useSession } from '@/features/session/session-gate';
import { QueryState } from '@/features/settings/section';
import { formatShortDate } from '@/lib/format';
import { messages } from '@/messages/pt-BR';
import { CYCLES_KEY, purchasingApi } from './api';

const dayOf = (date: string) => formatShortDate(new Date(`${date}T12:00:00Z`));
const units = (count: number) => (count === 1 ? '1 un.' : `${count} un.`);

const boughtOf = (cycle: CycleSummaryDto) => Math.max(0, cycle.neededUnits - cycle.missingUnits);

/** Quanto da lista já foi comprado: o único medidor em linha de lista (DESIGN §1). */
function Progress({ cycle }: { cycle: CycleSummaryDto }) {
  const bought = boughtOf(cycle);
  const share = cycle.neededUnits === 0 ? 0 : bought / cycle.neededUnits;
  return (
    <span className="flex items-center gap-3">
      <span aria-hidden className="h-1 w-32 overflow-hidden rounded-sm bg-border">
        <span
          className={`flow-fill block h-full ${share === 1 ? 'bg-success' : 'bg-accent'}`}
          style={{ transform: `scaleX(${share})` }}
        />
      </span>
      <span className="whitespace-nowrap text-text-muted">
        {bought} de {units(cycle.neededUnits)}
      </span>
    </span>
  );
}

export function CyclesScreen() {
  const router = useRouter();
  const { organization } = useSession();
  const amount = amountIn(organization.baseCurrency);
  const cycles = useQuery({ queryKey: CYCLES_KEY, queryFn: purchasingApi.cycles });
  const open = cycles.data?.filter((cycle) => cycle.status === 'open') ?? [];
  const missing = open.reduce((sum, cycle) => sum + cycle.missingUnits, 0);

  return (
    <>
      <PageHeader
        title={messages.nav.purchasing}
        fullActions
        description={
          cycles.data
            ? `${missing} ${
                missing === 1
                  ? 'unidade falta nas listas abertas'
                  : 'unidades faltam nas listas abertas'
              }`
            : undefined
        }
        actions={
          <>
            <Link href="/compras/despesas" className={buttonClass()}>
              Despesas gerais
            </Link>
            <Link href="/compras/nova" className={buttonClass('primary')}>
              Nova lista
            </Link>
          </>
        }
      />
      {!cycles.data ? (
        cycles.error ? (
          <QueryState error={cycles.error} onRetry={() => cycles.refetch()} />
        ) : (
          <ListSkeleton />
        )
      ) : cycles.data.length === 0 ? (
        <EmptyState
          title="Nenhuma lista de compras"
          action={
            <Link href="/compras/nova" className={buttonClass('primary')}>
              Montar a primeira lista
            </Link>
          }
        >
          {messages.empty.purchasing}
        </EmptyState>
      ) : (
        <div className="space-y-8">
          {(['open', 'closed'] as const).map((status) => {
            const group = cycles.data.filter((cycle) => cycle.status === status);
            if (group.length === 0) return null;
            const title = status === 'open' ? 'Em andamento' : 'Concluídas';
            const list = (
              <>
                <RecordList
                  label={`Listas de compras ${title.toLowerCase()}`}
                  rows={group}
                  onOpen={(cycle) => router.push(`/compras/${cycle.number}`)}
                  columns={[
                    { header: 'Lista', cell: (cycle) => cycle.name },
                    { header: 'Data', cell: (cycle) => dayOf(cycle.startsOn) },
                    { header: 'Progresso', cell: (cycle) => <Progress cycle={cycle} /> },
                    {
                      header: 'Falta',
                      cell: (cycle) => units(cycle.missingUnits),
                      numeric: true,
                    },
                    { header: 'Gasto', cell: (cycle) => amount(cycle.spentMinor), numeric: true },
                  ]}
                  summary={(cycle) => ({
                    title: cycle.name,
                    value: amount(cycle.spentMinor),
                    meta: `${dayOf(cycle.startsOn)} · ${status === 'open' ? `${boughtOf(cycle)} de ${units(cycle.neededUnits)} compradas` : 'fechada'}`,
                  })}
                />
              </>
            );
            if (status === 'closed') {
              return (
                <details key={status} id={`listas-${status}`} className="group scroll-mt-6">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-[14px] font-semibold [&::-webkit-details-marker]:hidden">
                    <span
                      aria-hidden
                      className="inline-block text-text-muted transition-transform group-open:rotate-90"
                    >
                      ›
                    </span>
                    {title}
                    <span className="font-mono text-[13px] font-normal text-text-muted">
                      {group.length}
                    </span>
                  </summary>
                  <div className="pb-2">{list}</div>
                </details>
              );
            }
            return (
              <Panel plain key={status} title={title} count={group.length} className="scroll-mt-6">
                <span id={`listas-${status}`} className="sr-only">
                  {title}
                </span>
                {list}
              </Panel>
            );
          })}
        </div>
      )}
    </>
  );
}
