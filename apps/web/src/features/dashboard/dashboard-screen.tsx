'use client';

import { type DashboardDto, type InsightsDto } from '@ordely/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { HandCoins, PackageCheck, Plus, ReceiptText } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { PageHeader, Panel } from '@/components/page-header';
import { buttonClass } from '@/components/ui/button';
import { FigureTiles, type KeyFigure, KeyFigures } from '@/components/ui/key-figures';
import { ListSkeleton } from '@/components/ui/record-list';
import { Select } from '@/components/ui/select';
import { amountIn } from '@/features/orders/labels';
import { useSession } from '@/features/session/session-gate';
import { QueryState } from '@/features/settings/section';
import { Attention } from './attention';
import { Key, WeekBars } from './charts';
import { Receivable } from './debtors';
import { FirstSteps } from './first-steps';
import { currentMonth, monthName, recentMonths } from './months';
import { RecentOrders } from './recent-orders';
import { dashboardOf, insightsOf } from './queries';
import { Categories, TopCustomers, TopProducts } from './sold';
import { monthFigures, Statement } from './statement';

const MONTHS = 12;

export function DashboardScreen() {
  const [month, setMonth] = useState(() => currentMonth());
  const { organization, can, me } = useSession();
  const dashboard = useQuery({
    ...dashboardOf(month),
    placeholderData: keepPreviousData,
  });
  const amount = amountIn(organization.baseCurrency);
  const data = dashboard.data;
  const finance = can('finance.read');

  // A análise é lida à parte: soma seis meses, e "Para fazer" não espera.
  const insights = useQuery({
    ...insightsOf(month),
    placeholderData: keepPreviousData,
    enabled: finance,
  });
  const started = data !== undefined && data.orders > 0;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';

  return (
    <>
      <PageHeader
        title={`${greeting}, ${me.user.name.split(' ')[0]}`}
        description="Vendas, saldos e o que fazer agora"
        actions={
          can('sales.write') ? (
            // No celular, o pedido novo já está na barra de baixo.
            <Link href="/pedidos/novo" className={buttonClass('primary', 'md', 'max-md:hidden')}>
              <Plus size={16} aria-hidden /> Novo pedido
            </Link>
          ) : null
        }
      >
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
          monthPicker={
            <Select
              label="Mês dos indicadores"
              className="w-48! rounded-full!"
              value={month}
              options={recentMonths(MONTHS).map((value) => ({ value, label: monthName(value) }))}
              onChange={setMonth}
            />
          }
        />
      ) : (
        <Attention data={data} amount={amount} />
      )}
    </>
  );
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

/**
 * A visão do negócio (DESIGN §9): no alto, os dois painéis de destaque, o vendido e o que falta
 * receber; depois o que fazer agora e os outros números do mês; embaixo, um painel por pergunta.
 */
function Analysis({
  data,
  insights,
  error,
  onRetry,
  amount,
  monthPicker,
}: {
  data: DashboardDto;
  insights: InsightsDto | undefined;
  error: Error | null;
  onRetry: () => void;
  amount: (minor: string) => string;
  monthPicker: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(340px,1fr)]">
        <div className={`glass pane min-w-0 ${insights ? 'hero' : ''}`}>
          {insights ? (
            <Statement
              trend={insights.trend}
              amount={amount}
              ready={data.ordersReady}
              action={monthPicker}
            />
          ) : error ? (
            <QueryState error={error} onRetry={onRetry} />
          ) : (
            <ListSkeleton />
          )}
        </div>
        {/* No celular, o que fazer vem antes do que falta receber. */}
        <div className="grid min-w-0 max-lg:order-last">
          <Receivable data={data} aging={insights?.aging} amount={amount} />
        </div>
        <div className="grid min-w-0 max-lg:order-last">
          <RecentOrders />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Attention data={data} amount={amount} />
          {insights ? <FigureTiles figures={monthFigures(insights.trend, amount)} /> : null}
        </div>
      </div>
      {insights ? (
        <div className="grid items-stretch gap-4 lg:grid-cols-2 xl:grid-cols-4">
          <TopProducts insights={insights} amount={amount} />
          <TopCustomers insights={insights} amount={amount} />
          <Categories insights={insights} amount={amount} />
          <Weeks data={data} amount={amount} />
        </div>
      ) : null}
    </div>
  );
}

/** Vendido e recebido em cada quarto do mês escolhido (PRODUCT §8). */
function Weeks({ data, amount }: { data: DashboardDto; amount: (minor: string) => string }) {
  const sold = data.weeks.reduce((sum, week) => sum + BigInt(week.salesMinor), 0n);
  return (
    <Panel title="Vendido e recebido por semana" fill>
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
    { label: 'Pedidos do mês', icon: ReceiptText, value: link(data.periodOrders, '/pedidos') },
    {
      label: plural(data.ordersReady, 'Pronto para entrega', 'Prontos para entrega'),
      icon: PackageCheck,
      value: link(data.ordersReady, '/pedidos?filtro=prontos'),
    },
    {
      label: plural(data.ordersWithBalance, 'Pedido com saldo', 'Pedidos com saldo'),
      icon: HandCoins,
      value: link(data.ordersWithBalance, '/pedidos?filtro=saldo'),
    },
  ];
}
