'use client';

import { ADMIN_PERIODS } from '@ordely/contracts';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ListSkeleton } from '@/components/ui/record-list';
import { StatusDot, type StatusTone } from '@/components/ui/status-indicator';
import { Meter, Sparkline } from '@/features/dashboard/charts';
import { QueryState } from '@/features/settings/section';

/** O console é uma folha só, dividida por filetes (DESIGN §9). */
export function Board({ children }: { children: ReactNode }) {
  return (
    <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border">
      {children}
    </div>
  );
}

/** A mesma folha em volta de uma lista, que já traz os filetes entre as linhas. */
export function ListBoard({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface [&>div]:border-y-0">
      {children}
    </div>
  );
}

export function Cell({
  title,
  aside,
  className = '',
  children,
}: {
  title?: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className={`min-w-0 bg-surface p-4 ${className}`}>
      {title ? (
        <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[14px] font-semibold">{title}</h2>
          {aside ? <span className="text-xs text-text-muted">{aside}</span> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

export function Figure({
  label,
  value,
  note,
  tone,
  values,
  big = false,
}: {
  big?: boolean;
  label: string;
  value: ReactNode;
  note?: ReactNode;
  tone?: 'success' | 'danger' | 'warning';
  values?: number[];
}) {
  const color = { success: 'text-success', danger: 'text-danger', warning: 'text-warning' };
  return (
    <div className="flex min-w-0 flex-col bg-surface p-4">
      <p className="text-[13px] text-text-muted">{label}</p>
      <p
        className={`font-display mt-0.5 font-semibold ${big ? 'text-[40px] leading-12' : 'text-[30px] leading-9'}`}
      >
        {value}
      </p>
      {note ? <p className={`text-xs ${tone ? color[tone] : 'text-text-muted'}`}>{note}</p> : null}
      {values && values.length > 1 ? (
        <div className="mt-auto pt-3">
          <Sparkline values={values} color="var(--chart-1)" />
        </div>
      ) : null}
    </div>
  );
}

/** "+3 sobre o período anterior", com a cor de quem olha: subir erro é ruim. */
export function versus(
  { current, previous }: { current: number; previous: number },
  lowerIsBetter = false,
): { note: string; tone?: 'success' | 'danger' } {
  const delta = current - previous;
  if (delta === 0) return { note: 'igual ao período anterior' };
  return {
    note: `${delta > 0 ? '+' : ''}${delta.toLocaleString('pt-BR')} sobre o período anterior`,
    tone: delta > 0 === !lowerIsBetter ? 'success' : 'danger',
  };
}

export function PeriodPicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (days: number) => void;
}) {
  return (
    <div role="group" aria-label="Período" className="flex rounded-sm border border-border-strong">
      {ADMIN_PERIODS.map((days) => (
        <button
          key={days}
          type="button"
          aria-pressed={days === value}
          onClick={() => onChange(days)}
          className="h-11 border-l border-border px-3 text-[13px] text-text-muted first:border-l-0 aria-pressed:bg-surface-subtle aria-pressed:font-semibold aria-pressed:text-text md:h-8"
        >
          {days} dias
        </button>
      ))}
    </div>
  );
}

const dayLabel = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

/** Uma série por dia, com o período anterior tracejado; ao passar o mouse, o número do dia. */
export function DayChart({
  days,
  values,
  previous,
  unit,
  bars = false,
  color = 'var(--chart-1)',
  height = 240,
  labels,
}: {
  days: string[];
  values: number[];
  previous?: number[];
  unit: string;
  bars?: boolean;
  color?: string;
  height?: number;
  labels?: string[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const left = 40;
  const bottom = 22;
  const count = values.length;
  const top = Math.max(1, ...values, ...(previous ?? []));
  const step = Math.max(1, Math.ceil(top / 4));
  const max = step * 4;
  const band = (width - left) / Math.max(1, count);
  const x = (i: number) =>
    bars ? left + band * (i + 0.5) : left + (i * (width - left - 4)) / Math.max(1, count - 1);
  const y = (v: number) => 6 + (height - bottom - 6) * (1 - v / max);
  const line = (list: number[]) =>
    list.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const label = (i: number) => labels?.[i] ?? dayLabel(days[i] ?? '');
  const every = Math.ceil(count / 6);
  const total = values.reduce((sum, v) => sum + v, 0);

  return (
    <div
      ref={ref}
      role="img"
      aria-label={`${unit}: ${total.toLocaleString('pt-BR')} em ${count} pontos`}
      className="relative w-full"
      style={{ height }}
      onMouseLeave={() => setActive(null)}
      onMouseMove={(event) => {
        const px = event.clientX - event.currentTarget.getBoundingClientRect().left - left;
        const at = bars
          ? Math.floor(px / band)
          : Math.round((px / (width - left - 4)) * (count - 1));
        setActive(Math.min(count - 1, Math.max(0, at)));
      }}
    >
      {width > 0 ? (
        <svg width={width} height={height} className="block" aria-hidden>
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i}>
              <line x1={left} x2={width} y1={y(step * i)} y2={y(step * i)} stroke="var(--border)" />
              <text x={0} y={y(step * i) + 4} fontSize={11} fill="var(--text-muted)">
                {(step * i).toLocaleString('pt-BR', { notation: 'compact' })}
              </text>
            </g>
          ))}
          {values.map((_, i) =>
            i % every === 0 ? (
              <text
                key={i}
                x={x(i)}
                y={height - 5}
                fontSize={11}
                fill="var(--text-muted)"
                textAnchor={i === 0 && !bars ? 'start' : 'middle'}
              >
                {label(i)}
              </text>
            ) : null,
          )}
          {bars ? (
            values.map((v, i) => (
              <rect
                key={i}
                x={x(i) - Math.max(2, band - 4) / 2}
                y={y(v)}
                width={Math.max(2, band - 4)}
                height={Math.max(0, y(0) - y(v))}
                rx={2}
                fill={color}
                opacity={i === count - 1 || i === active ? 1 : 0.45}
              />
            ))
          ) : (
            <>
              {previous ? (
                <path
                  d={line(previous)}
                  fill="none"
                  stroke="var(--text-faint)"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                />
              ) : null}
              <path
                d={`${line(values)}L${x(count - 1)},${y(0)}L${x(0)},${y(0)}Z`}
                fill={color}
                opacity={0.14}
              />
              <path
                d={line(values)}
                fill="none"
                stroke={color}
                strokeWidth={2}
                strokeLinejoin="round"
              />
              <circle cx={x(count - 1)} cy={y(values[count - 1] ?? 0)} r={3.5} fill={color} />
            </>
          )}
        </svg>
      ) : null}
      {active !== null ? (
        <div
          className="menu pointer-events-none absolute top-0 z-10 whitespace-nowrap px-2.5 py-1.5 text-xs"
          style={{ left: Math.min(Math.max(0, x(active) - 70), Math.max(0, width - 170)) }}
        >
          {label(active)} · <b>{(values[active] ?? 0).toLocaleString('pt-BR')}</b> {unit}
          {previous ? (
            <span className="block text-text-muted">
              antes: {(previous[active] ?? 0).toLocaleString('pt-BR')}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Lista ordenada, cada linha com a barra do tamanho da maior. */
export function Ranking({
  rows,
  color = 'var(--chart-1)',
  empty,
}: {
  rows: { key: string; label: string; value: number; text?: string; onOpen?: () => void }[];
  color?: string;
  empty: string;
}) {
  const max = Math.max(0, ...rows.map((row) => row.value));
  if (rows.length === 0) return <p className="text-[13px] text-text-muted">{empty}</p>;
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => (
        <li key={row.key}>
          <div className="flex justify-between gap-3 text-[13px]">
            {row.onOpen ? (
              <button type="button" onClick={row.onOpen} className="min-w-0 truncate text-left">
                {row.label}
              </button>
            ) : (
              <span className="min-w-0 truncate">{row.label}</span>
            )}
            <span className="shrink-0 text-text-muted">
              {row.text ?? row.value.toLocaleString('pt-BR')}
            </span>
          </div>
          <Meter value={row.value} max={max} color={color} />
        </li>
      ))}
    </ul>
  );
}

export function Dot({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <StatusDot tone={tone} />
      {children}
    </span>
  );
}

/** Carregando, erro ou o conteúdo: cada bloco da tela cuida do seu. */
export function Loaded<T>({
  query,
  children,
}: {
  query: { data: T | undefined; error: Error | null; refetch: () => unknown };
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return children(query.data);
  if (query.error) return <QueryState error={query.error} onRetry={() => query.refetch()} />;
  return <ListSkeleton />;
}
