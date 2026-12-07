'use client';

import type { AdminOverviewDto, AdminStoreDto } from '@ordely/contracts';
import { money } from '@ordely/domain';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/page-header';
import { StatusDot, type StatusTone } from '@/components/ui/status-indicator';
import { Donut } from '@/features/dashboard/charts';
import { formatMoney } from '@/lib/format';
import { useOverview, useStores } from './api';
import { Board, Cell, DayChart, Dot, Figure, Loaded, PeriodPicker, Ranking, versus } from './parts';
import { daysUntil, health, healthLabels, riskOf } from './signals';
import { StoreSheet } from './store-sheets';

const SERIES = [
  ['activePeople', 'Ativos', 'pessoas'],
  ['signups', 'Cadastros', 'cadastros'],
  ['orders', 'Pedidos', 'pedidos'],
  ['requests', 'Requisições', 'requisições'],
] as const;

const percent = (value: number | null) =>
  value === null
    ? '—'
    : value.toLocaleString('pt-BR', { style: 'percent', maximumFractionDigits: 2 });

export function OverviewScreen() {
  const [days, setDays] = useState(30);
  const overview = useOverview(days);
  const stores = useStores();
  const [open, setOpen] = useState<AdminStoreDto>();
  return (
    <>
      <PageHeader title="Visão geral" actions={<PeriodPicker value={days} onChange={setDays} />} />
      <Loaded query={overview}>
        {(data) => (
          <Loaded query={stores}>
            {(list) => (
              // Enquanto o período novo carrega, vale o tamanho do que está na tela.
              <Panorama data={data} stores={list} days={data.series.length / 2} onOpen={setOpen} />
            )}
          </Loaded>
        )}
      </Loaded>
      {open ? <StoreSheet store={open} onClose={() => setOpen(undefined)} /> : null}
    </>
  );
}

function Panorama({
  data,
  stores,
  days,
  onOpen,
}: {
  data: AdminOverviewDto;
  stores: AdminStoreDto[];
  days: number;
  onOpen: (store: AdminStoreDto) => void;
}) {
  const [series, setSeries] = useState<(typeof SERIES)[number][0]>('activePeople');
  const [, seriesName, unit] = SERIES.find(([key]) => key === series)!;
  const recent = data.series.slice(days);
  const now = new Date();
  const todo: [number, string, string, StatusTone][] = [
    [
      stores.filter((s) => s.status === 'trialing' && (daysUntil(s.trialEndsAt, now) ?? 99) <= 7)
        .length,
      'Testes que vencem em 7 dias',
      '/admin/testes',
      'warning',
    ],
    [
      stores.filter((store) => riskOf(store, now)).length,
      'Lojas em risco de sair',
      '/admin/cancelamentos',
      'danger',
    ],
    [
      stores.filter((store) => health(store, now) === 'new').length,
      'Lojas que nunca criaram pedido',
      '/admin/lojas',
      'faint',
    ],
    [
      recent.reduce((sum, row) => sum + row.errors, 0),
      'Erros do servidor no período',
      '/admin/tecnico',
      'danger',
    ],
  ];
  const usage = (['active', 'idle', 'new'] as const).map((key, index) => ({
    label: healthLabels[key][0],
    tone: healthLabels[key][1],
    value: stores.filter((store) => health(store, now) === key).length,
    color: ['var(--chart-1)', 'var(--chart-3)', 'var(--chart-rest)'][index]!,
  }));
  const sold = data.soldMinor.current;
  const funnel = data.activation;
  const share = (count: number) =>
    `${count} · ${funnel.stores ? Math.round((count / funnel.stores) * 100) : 0}%`;
  return (
    <Board>
      <div className="grid gap-px sm:grid-cols-2 xl:grid-cols-[1.25fr_repeat(4,minmax(0,1fr))] sm:*:first:col-span-2 xl:*:first:col-span-1">
        <Figure
          big
          label="Lojas ativas"
          value={
            <>
              {data.activeStores.current}{' '}
              <span className="text-[15px] font-normal text-text-muted">
                de {data.totals.stores}
              </span>
            </>
          }
          {...versus(data.activeStores)}
        />
        <Figure
          label="Pessoas ativas"
          value={data.activePeople.current}
          {...versus(data.activePeople)}
          values={recent.map((row) => row.activePeople)}
        />
        <Figure
          label="Pedidos criados"
          value={data.orders.current.toLocaleString('pt-BR')}
          {...versus(data.orders)}
          values={recent.map((row) => row.orders)}
        />
        <Figure
          label="Vendido por todas as lojas"
          value={sold === null ? '—' : formatMoney(money(BigInt(sold), 'BRL'))}
          note={sold === null ? 'Aparece com 3 ou mais lojas vendendo' : 'Soma, sem separar lojas'}
        />
        <Figure
          label="Requisições com erro"
          value={percent(data.errorRate.current)}
          note={`antes: ${percent(data.errorRate.previous)}`}
          values={recent.map((row) => row.errors)}
        />
      </div>
      <div className="grid gap-px xl:grid-cols-[2fr_1fr]">
        <Cell
          title="Crescimento e uso"
          aside={
            <span role="group" aria-label="Série" className="flex flex-wrap">
              {SERIES.map(([key, name]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={key === series}
                  onClick={() => setSeries(key)}
                  className="min-h-8 rounded-sm px-2.5 aria-pressed:bg-surface-subtle aria-pressed:font-semibold aria-pressed:text-text"
                >
                  {name}
                </button>
              ))}
            </span>
          }
        >
          <DayChart
            days={recent.map((row) => row.day)}
            values={recent.map((row) => row[series])}
            previous={data.series.slice(0, days).map((row) => row[series])}
            unit={unit}
          />
          <p className="mt-2 text-xs text-text-muted">
            {seriesName} por dia; tracejado, o período anterior.
            {data.trackingSince
              ? ` Uso registrado desde ${data.trackingSince.split('-').reverse().join('/')}.`
              : ''}
          </p>
        </Cell>
        <Cell title="Precisa de atenção">
          <ul className="divide-y divide-border">
            {todo.map(([count, label, href, tone]) => (
              <li key={label}>
                <Link href={href} className="flex min-h-12 items-center gap-3 hover:underline">
                  <span className="w-9 font-mono text-[18px] font-semibold">{count}</span>
                  <StatusDot tone={count ? tone : 'faint'} />
                  <span className="text-[13px]">{label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Cell>
      </div>
      <div className="grid gap-px lg:grid-cols-2 xl:grid-cols-3">
        <Cell title="Lojas que mais usam" aside="pedidos em 30 dias">
          <Ranking
            empty="Nenhum pedido nos últimos 30 dias."
            rows={[...stores]
              .filter((store) => store.orders30 > 0)
              .sort((a, b) => b.orders30 - a.orders30)
              .slice(0, 6)
              .map((store) => ({
                key: store.organizationId,
                label: store.name,
                value: store.orders30,
                onOpen: () => onOpen(store),
              }))}
          />
        </Cell>
        <Cell title="Ativação das lojas" aside={`${funnel.stores} criadas`}>
          <Ranking
            empty="Nenhuma loja ainda."
            color="var(--chart-2)"
            rows={(
              [
                ['Criaram a loja', funnel.stores],
                ['Cadastraram produto', funnel.withProduct],
                ['Criaram pedido', funnel.withOrder],
                ['Montaram lista de compras', funnel.withPurchaseList],
                ['Têm mais de uma pessoa', funnel.withTeam],
              ] as const
            ).map(([label, count]) => ({
              key: label,
              label,
              value: count,
              text: share(count),
            }))}
          />
        </Cell>
        <Cell title="Lojas por uso" className="lg:col-span-2 xl:col-span-1">
          <div className="flex flex-wrap items-center gap-5">
            <Donut parts={usage} center={String(stores.length)} caption="lojas" />
            <ul className="min-w-36 flex-1 text-[13px]">
              {usage.map((part) => (
                <li key={part.label} className="flex justify-between gap-3 py-1">
                  <Dot tone={part.tone}>{part.label}</Dot>
                  <span className="text-text-muted">{part.value}</span>
                </li>
              ))}
            </ul>
          </div>
        </Cell>
      </div>
    </Board>
  );
}
