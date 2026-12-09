'use client';

import {
  type DashboardDto,
  dashboardSchema,
  type InsightsDto,
  insightsSchema,
} from '@ordely/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader, Panel } from '@/components/page-header';
import { type KeyFigure, KeyFigures } from '@/components/ui/key-figures';
import { ListSkeleton } from '@/components/ui/record-list';
import { Select } from '@/components/ui/select';
import { amountIn } from '@/features/orders/labels';
import { useSession } from '@/features/session/session-gate';
import { QueryState } from '@/features/settings/section';
import { api } from '@/lib/api';
import { Attention } from './attention';
import { Key, WeekBars } from './charts';
import { Debtors, Receivable, receivableFigure } from './debtors';
import { FirstSteps } from './first-steps';
import { currentMonth, monthName, recentMonths } from './months';
import { Categories, TopCustomers, TopProducts } from './sold';
import { monthFigures, Statement } from './statement';

const MONTHS = 12;

export function DashboardScreen() {
  const [month, setMonth] = useState(() => currentMonth());
  const { organization, can, me } = useSession();
  const dashboard = useQuery({
    // Começa por "purchasing" para ser relido quando compras e pedidos mudam.
    queryKey: ['purchasing', 'dashboard', month],
    queryFn: () => api.get(`/dashboard?month=${month}`, dashboardSchema),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  const amount = amountIn(organization.baseCurrency);
  const data = dashboard.data;
  const finance = can('finance.read');

  // A análise é lida à parte: soma seis meses, e "Para fazer" não espera.
  const insights = useQuery({
    queryKey: ['purchasing', 'insights', month],
    queryFn: () => api.get(`/dashboard/insights?month=${month}`, insightsSchema),
    placeholderData: keepPreviousData,
    enabled: finance,
    staleTime: 0,
  });
  const started = data !== undefined && data.orders > 0;
  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';

  return (
    <>
      <PageHeader
        fullActions
        title={`${greeting}, ${me.user.name.split(' ')[0]}`}
        description={`${now.toLocaleDateString('pt-BR', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })} · ${organization.name}`}
        actions={
          finance && started ? (
            <Select
              label="Mês dos indicadores"
              className="w-52!"
              value={month}
              options={recentMonths(MONTHS).map((value) => ({ value, label: monthName(value) }))}
              onChange={setMonth}
            />
          ) : null
        }
      >
        {started && finance && insights.data ? (
          <KeyFigures
            figures={[
              ...monthFigures(insights.data.trend, amount),
              ...receivableFigure(data, insights.data.aging, amount),
            ]}
          />
        ) : null}
        {started && !finance ? <KeyFigures figures={counts(data)} /> : null}
      </PageHeader>
      {!data ? (
        dashboard.error ? (
          <QueryState error={dashboard.error} onRetry={() => dashboard.refetch()} />
        ) : (
          <ListSkeleton />
        )
      ) : data.orders === 0 ? (
        <FirstSteps />
      ) : finance ? (
        <Analysis
          data={data}
          insights={insights.data}
          error={insights.error}
          onRetry={() => insights.refetch()}
          amount={amount}
        />
      ) : (
        <Attention data={data} amount={amount} />
      )}
    </>
  );
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

/**
 * A visão do negócio (DESIGN §9): o gráfico dos seis meses e o que fazer agora à esquerda, o que
 * mais vende e quem mais deve à direita, e embaixo um bloco por pergunta.
 */
function Analysis({
  data,
  insights,
  error,
  onRetry,
  amount,
}: {
  data: DashboardDto;
  insights: InsightsDto | undefined;
  error: Error | null;
  onRetry: () => void;
  amount: (minor: string) => string;
}) {
  const block = 'h-full min-w-0 rounded-lg border border-border bg-surface p-4 md:p-5';
  return (
    <div className="flex flex-col gap-5">
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <div className={block}>
            {insights ? (
              <Statement trend={insights.trend} amount={amount} ready={data.ordersReady} />
            ) : error ? (
              <QueryState error={error} onRetry={onRetry} />
            ) : (
              <ListSkeleton />
            )}
          </div>
          {/* No celular, o que fazer vem antes do resultado. */}
          <div className="min-w-0 max-xl:order-first">
            <Attention data={data} amount={amount} />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          {insights ? <TopProducts insights={insights} amount={amount} /> : null}
          <Debtors data={data} amount={amount} />
        </div>
      </div>
      {insights ? (
        <div className="grid items-stretch gap-5 lg:grid-cols-2 2xl:grid-cols-4">
          <div className={block}>
            <Categories insights={insights} amount={amount} />
          </div>
          <div className={block}>
            <Weeks data={data} amount={amount} />
          </div>
          {data.receivableMinor === null ? null : (
            <div className={block}>
              <Receivable data={data} aging={insights.aging} amount={amount} />
            </div>
          )}
          <div className={block}>
            <TopCustomers insights={insights} amount={amount} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Vendido e recebido em cada quarto do mês escolhido (PRODUCT §8). */
function Weeks({ data, amount }: { data: DashboardDto; amount: (minor: string) => string }) {
  const sold = data.weeks.reduce((sum, week) => sum + BigInt(week.salesMinor), 0n);
  return (
    <Panel plain title="Vendido e recebido por semana">
      {data.weeks.length === 0 || sold === 0n ? (
        <p className="py-3 text-text-muted">Nada vendido neste mês.</p>
      ) : (
        <>
          <div className="mb-3">
            <Key
              items={[
                { label: 'Vendido', color: 'var(--chart-sold)' },
                { label: 'Recebido', color: 'var(--chart-received)' },
              ]}
            />
          </div>
          <WeekBars
            weeks={data.weeks.map((week) => ({
              label: `${week.fromDay}–${week.toDay}`,
              sold: Number(week.salesMinor),
              received: Number(week.receivedMinor),
            }))}
          />
          <table className="sr-only">
            <caption>Vendido e recebido por semana</caption>
            <thead>
              <tr>
                <th scope="col">Dias</th>
                <th scope="col">Vendido</th>
                <th scope="col">Recebido</th>
              </tr>
            </thead>
            <tbody>
              {data.weeks.map((week) => (
                <tr key={week.fromDay}>
                  <th scope="row">
                    {week.fromDay} a {week.toDay}
                  </th>
                  <td>{amount(week.salesMinor)}</td>
                  <td>{amount(week.receivedMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Panel>
  );
}

/** Para quem não vê o financeiro: as contagens do mês, sem dinheiro. */
function counts(data: DashboardDto): KeyFigure[] {
  const link = (value: number, href: string) => (
    <Link href={href} className="hover:text-accent-text">
      {value}
    </Link>
  );
  return [
    { label: 'Pedidos do mês', value: link(data.periodOrders, '/pedidos') },
    {
      label: plural(data.ordersReady, 'Pronto para entrega', 'Prontos para entrega'),
      value: link(data.ordersReady, '/pedidos?filtro=prontos'),
    },
    {
      label: plural(data.ordersWithBalance, 'Pedido com saldo', 'Pedidos com saldo'),
      value: link(data.ordersWithBalance, '/pedidos?filtro=saldo'),
    },
  ];
}
