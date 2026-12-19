'use client';

import { type CSSProperties, type ReactNode, useEffect, useId, useRef, useState } from 'react';

/**
 * Os gráficos do painel (DESIGN §9), em SVG desenhado na largura real do quadro: o texto fica
 * sempre no mesmo tamanho. Todos repetem números que estão escritos ao lado ou numa tabela, por
 * isso ficam fora do leitor de tela.
 */

const compactFormat = new Intl.NumberFormat('pt-BR', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** "31,3 mil", para eixos e rótulos curtos. */
export const compact = (minor: string | number) => compactFormat.format(Number(minor) / 100);

/** As cores das partes, na ordem das maiores para as menores; a última é "Outras". */
export const SERIES = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
] as const;
export const REST = 'var(--chart-rest)';

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [[width, height], setSize] = useState([0, 0]);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry)
        setSize([Math.round(entry.contentRect.width), Math.round(entry.contentRect.height)]);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width, height] as const;
}

/**
 * Curva que passa por todos os pontos sem inventar picos entre eles: a inclinação é zero onde a
 * série vira, e nunca passa do valor dos vizinhos (interpolação monótona).
 */
export function curve(points: [number, number][]): string {
  const [first] = points;
  if (!first) return '';
  const slopes = points.slice(1).map(([x, y], i) => (y - points[i]![1]) / (x - points[i]![0] || 1));
  const tangents = points.map((_, i) => {
    const before = slopes[i - 1];
    const after = slopes[i];
    if (before === undefined || after === undefined) return before ?? after ?? 0;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  const at = (value: number) => value.toFixed(1);
  return points.slice(1).reduce(
    (d, [x, y], i) => {
      const [px, py] = points[i]!;
      const third = (x - px) / 3;
      return `${d}C${at(px + third)},${at(py + tangents[i]! * third)} ${at(x - third)},${at(y - tangents[i + 1]! * third)} ${at(x)},${at(y)}`;
    },
    `M${at(first[0])},${at(first[1])}`,
  );
}

/** O recorte que se abre da esquerda para a direita e desenha o gráfico. */
function Reveal({ id, width, height }: { id: string; width: number; height: number }) {
  return (
    <clipPath id={id}>
      <rect x={-4} y={-4} width={width + 8} height={height + 8} className="chart-reveal" />
    </clipPath>
  );
}

/** A linha dos seis meses ao lado de cada número, sem eixos; o último ponto marcado. */
export function Sparkline({ values, color }: { values: number[]; color: string }) {
  const [ref, width] = useSize<HTMLDivElement>();
  const id = useId();
  const height = 32;
  const max = Math.max(...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const points = values.map(
    (value, i) =>
      [
        3 + (i * (width - 6)) / Math.max(1, values.length - 1),
        height - 3 - ((value - min) / span) * (height - 8),
      ] as [number, number],
  );
  const last = points.at(-1);
  return (
    <div ref={ref} aria-hidden className="h-8 w-full">
      {width > 0 && last ? (
        <svg width={width} height={height} className="block overflow-visible">
          <Reveal id={id} width={width} height={height} />
          <g clipPath={`url(#${id})`}>
            <path
              d={`${curve(points)}L${last[0]},${height}L${points[0]![0]},${height}Z`}
              fill={color}
              opacity={0.16}
            />
            <path
              d={curve(points)}
              fill="none"
              stroke={color}
              strokeWidth={1.75}
              strokeLinejoin="round"
            />
            <circle cx={last[0]} cy={last[1]} r={2.75} fill={color} />
          </g>
        </svg>
      ) : null}
    </div>
  );
}

export interface TrendPoint {
  label: string;
  sold: number;
  received: number;
  profit: number | null;
  /** O vendido por extenso, na etiqueta do mês. */
  value: string;
  /** "dezembro de 2026". */
  when: string;
  /** A variação sobre o mês anterior. */
  delta: string | null;
  /** Os outros números do mês, ao apontar. */
  tip: ReactNode;
}

const TIP_WIDTH = 188;
/** Abaixo disso o gráfico não se lê; acima, ele ocupa a altura do painel. */
const MIN_HEIGHT = 290;

/**
 * Vendido em área riscada, recebido em linha cheia e lucro realizado em linha pontilhada, nos seis
 * meses: numa cor só, é o traço que separa as séries. A etiqueta diz o valor, a variação e o mês
 * marcado, que é o último até alguém apontar outro.
 */
export function TrendChart({ points }: { points: TrendPoint[] }) {
  const [ref, width, measured] = useSize<HTMLDivElement>();
  const height = Math.max(MIN_HEIGHT, measured);
  const [active, setActive] = useState<number | null>(null);
  const id = useId();
  const pad = { left: 48, right: 20, top: 76, bottom: 28 };
  const values = points.flatMap((p) => [p.sold, p.received, p.profit ?? 0]);
  const top = niceCeiling(Math.max(1, ...values));
  const bottom = Math.min(0, ...values) < 0 ? -niceCeiling(-Math.min(...values)) : 0;
  const plot = { w: Math.max(0, width - pad.left - pad.right), h: height - pad.top - pad.bottom };
  const step = plot.w / Math.max(1, points.length - 1);
  const x = (i: number) => pad.left + step * i;
  const y = (v: number) => pad.top + plot.h * (1 - (v - bottom) / (top - bottom));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => bottom + (top - bottom) * t);
  const last = points.length - 1;
  const marked = active ?? last;
  const point = points[marked];
  const line = (value: (p: TrendPoint) => number) =>
    curve(points.map((p, i) => [x(i), y(value(p))] as [number, number]));
  const sold = line((p) => p.sold);

  return (
    <div
      ref={ref}
      aria-hidden
      className="relative w-full flex-1"
      style={{ minHeight: MIN_HEIGHT }}
      onMouseLeave={() => setActive(null)}
    >
      {width > 0 && point ? (
        <svg width={width} height={height} className="absolute inset-0">
          <Reveal id={`${id}-reveal`} width={width} height={height} />
          <pattern id={`${id}-bars`} width={5} height={height} patternUnits="userSpaceOnUse">
            <rect width={2} height={height} fill="var(--chart-1)" opacity={0.85} />
          </pattern>
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y(tick)}
                y2={y(tick)}
                stroke={tick === 0 ? 'var(--border-strong)' : 'var(--border)'}
              />
              <text
                x={pad.left - 12}
                y={y(tick) + 4}
                textAnchor="end"
                fontSize={11}
                fill="var(--text-muted)"
              >
                {tick === 0 ? '0' : compact(tick)}
              </text>
            </g>
          ))}
          {points.map((p, i) => (
            <text
              key={p.label}
              x={x(i)}
              y={height - 8}
              textAnchor="middle"
              fontSize={12}
              fontWeight={i === marked ? 600 : 400}
              fill={i === marked ? 'var(--text)' : 'var(--text-muted)'}
            >
              {p.label}
            </text>
          ))}
          <g clipPath={`url(#${id}-reveal)`}>
            <path d={`${sold}L${x(last)},${y(0)}L${x(0)},${y(0)}Z`} fill={`url(#${id}-bars)`} />
            <path
              d={line((p) => p.received)}
              fill="none"
              stroke="var(--chart-2)"
              strokeWidth={2.5}
              strokeLinecap="round"
            />
            {points.some((p) => p.profit !== null) ? (
              <path
                d={line((p) => p.profit ?? 0)}
                fill="none"
                stroke="var(--chart-2)"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeDasharray="1 6"
              />
            ) : null}
            <circle
              cx={x(marked)}
              cy={y(point.sold)}
              r={5}
              fill="var(--text)"
              stroke="var(--panel-lead)"
              strokeWidth={2}
            />
          </g>
          {points.map((p, i) => (
            <rect
              key={p.label}
              x={x(i) - step / 2}
              y={0}
              width={step}
              height={height}
              fill="transparent"
              onMouseEnter={() => setActive(i)}
            />
          ))}
        </svg>
      ) : null}
      {width > 0 && point ? (
        <div
          className="chart-tip pointer-events-none absolute z-10 rounded-md px-3 py-2 text-[12px]"
          style={{
            width: TIP_WIDTH,
            left: Math.min(Math.max(0, x(marked) - TIP_WIDTH / 2), width - TIP_WIDTH),
            bottom: height - y(Math.max(0, point.sold)) + 12,
          }}
        >
          <span className="flex items-center justify-between gap-2">
            <span className="text-[15px] font-semibold">{point.value}</span>
            {point.delta ? (
              <span className="text-[11.5px] font-semibold">{point.delta}</span>
            ) : null}
          </span>
          <span className="block">em {point.when}</span>
          {active === null ? null : <span className="mt-1.5 block">{point.tip}</span>}
        </div>
      ) : null}
    </div>
  );
}

/** O próximo valor redondo acima, para o topo do eixo: 31 mil vira 40 mil. */
function niceCeiling(value: number) {
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 4, 5, 10].find((s) => s * power >= value) ?? 10;
  return step * power;
}

/** O todo em fatias, maiores primeiro, com o total no meio. */
export function Donut({
  parts,
  center,
  caption,
}: {
  parts: { value: number; color: string }[];
  center: string;
  caption: string;
}) {
  const size = 132;
  const stroke = 13;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = parts.reduce((sum, part) => sum + part.value, 0) || 1;
  const lengths = parts.map((part) => (part.value / total) * circumference);
  const id = useId();
  const offsets = lengths.map((_, i) => lengths.slice(0, i).reduce((sum, l) => sum + l, 0));
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="shrink-0"
    >
      {/* A rosca se abre no sentido do relógio. */}
      <mask id={id}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#fff"
          strokeWidth={stroke + 2}
          strokeDasharray={circumference}
          className="ring-sweep"
          style={{ '--ring': circumference } as CSSProperties}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </mask>
      <g mask={`url(#${id})`} className="dim-others">
        {parts.map((part, i) => {
          const length = lengths[i] ?? 0;
          const gap = parts.length > 1 ? 2 : 0;
          const slice = (
            <circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={part.color}
              strokeWidth={stroke}
              strokeDasharray={`${Math.max(0, length - gap)} ${circumference}`}
              strokeDashoffset={-(offsets[i] ?? 0)}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          );
          return slice;
        })}
      </g>
      <text
        x={size / 2}
        y={size / 2 - 1}
        textAnchor="middle"
        fontSize={17}
        fontWeight={600}
        fill="var(--text)"
      >
        {center}
      </text>
      <text
        x={size / 2}
        y={size / 2 + 17}
        textAnchor="middle"
        fontSize={11}
        fill="var(--text-muted)"
      >
        {caption}
      </text>
    </svg>
  );
}

/** Uma barra só, repartida nas partes do todo. */
export function ShareBar({ parts }: { parts: { value: number; color: string }[] }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  if (total === 0) return <div aria-hidden className="h-2 rounded-full bg-surface-subtle" />;
  return (
    <div aria-hidden className="meter-grow flex h-2 gap-0.5 overflow-hidden rounded-full">
      {parts
        .filter((part) => part.value > 0)
        .map((part, i) => (
          <span
            key={i}
            className="block h-full"
            style={{ width: `${(part.value / total) * 100}%`, background: part.color }}
          />
        ))}
    </div>
  );
}

/** A barra sob cada linha de uma lista ordenada, do tamanho da maior. */
export function Meter({ value, max, color }: { value: number; max: number; color: string }) {
  return (
    <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface-subtle">
      <span
        className="meter-grow block h-full rounded-full"
        style={{ width: `${max > 0 ? (value / max) * 100 : 0}%`, background: color }}
      />
    </span>
  );
}

/** Vendido e recebido em cada quarto do mês, lado a lado. */
export function WeekBars({
  weeks,
}: {
  weeks: { label: string; sold: number; received: number }[];
}) {
  const [ref, width, measured] = useSize<HTMLDivElement>();
  const height = Math.max(176, measured);
  const pad = { top: 20, bottom: 24 };
  const top = Math.max(1, ...weeks.flatMap((w) => [w.sold, w.received]));
  const y = (v: number) => pad.top + (height - pad.top - pad.bottom) * (1 - Math.max(0, v) / top);
  const group = width / Math.max(1, weeks.length);
  const bar = Math.min(26, group * 0.3);
  return (
    <div ref={ref} aria-hidden className="relative min-h-44 w-full flex-1">
      {width > 0 ? (
        <svg width={width} height={height} className="dim-others absolute inset-0">
          <line x1={0} x2={width} y1={y(0)} y2={y(0)} stroke="var(--border-strong)" />
          {weeks.map((week, i) => {
            const center = group * i + group / 2;
            return (
              <g key={week.label}>
                {/* A coluna inteira responde ao mouse, mesmo na semana sem vendas. */}
                <rect x={group * i} width={group} height={height} fill="transparent" />
                <rect
                  x={center - bar - 1.5}
                  y={y(week.sold)}
                  width={bar}
                  height={y(0) - y(week.sold)}
                  rx={4}
                  className="bar-grow"
                  style={{ animationDelay: `${i * 70}ms` }}
                  fill="var(--chart-sold)"
                />
                <rect
                  x={center + 1.5}
                  y={y(week.received)}
                  width={bar}
                  height={y(0) - y(week.received)}
                  rx={4}
                  className="bar-grow"
                  style={{ animationDelay: `${i * 70 + 40}ms` }}
                  fill="var(--chart-received)"
                />
                <text
                  x={center}
                  y={y(Math.max(week.sold, week.received)) - 7}
                  textAnchor="middle"
                  fontSize={11}
                  fill="var(--text-muted)"
                >
                  {compact(week.sold)}
                </text>
                <text
                  x={center}
                  y={height - 7}
                  textAnchor="middle"
                  fontSize={11.5}
                  fill="var(--text-muted)"
                >
                  {week.label}
                </text>
              </g>
            );
          })}
        </svg>
      ) : null}
    </div>
  );
}

/** Como cada série aparece no gráfico. */
type Mark = 'block' | 'bars' | 'line' | 'dots';

/** A chave de um gráfico, em texto, com o traço de cada série. */
export function Key({ items }: { items: { label: string; color: string; mark?: Mark }[] }) {
  return (
    <span aria-hidden className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-text-muted">
      {items.map(({ label, color, mark = 'block' }) => (
        <span key={label} className="inline-flex items-center gap-1.5">
          <span
            className={
              mark === 'line' || mark === 'dots' ? 'h-0.5 w-3.5' : 'size-2.5 rounded-[2px]'
            }
            style={{
              background:
                mark === 'bars'
                  ? `repeating-linear-gradient(90deg, ${color} 0 2px, transparent 2px 4px)`
                  : mark === 'dots'
                    ? `repeating-linear-gradient(90deg, ${color} 0 2px, transparent 2px 5px)`
                    : color,
            }}
          />
          {label}
        </span>
      ))}
    </span>
  );
}
