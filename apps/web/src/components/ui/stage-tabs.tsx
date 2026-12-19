'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { SlidingPill } from './sliding-pill';

export interface StageTab<T extends string> {
  value: T;
  label: string;
  /** Quantos há na aba, quando ajuda a escolher (filtros de situação). */
  count?: number;
}

/**
 * As abas do app (etapas, categorias, situação, visões de uma tela): uma cápsula, com a contagem
 * quando há, e o fundo roxo que desliza até a escolhida. O conteúdo vai num `TabPanel`, e o total
 * da aba escolhida fica na linha de baixo, em `TabTotal`.
 */
export function StageTabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
  soft = false,
  className = '',
}: {
  label: string;
  tabs: StageTab<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Um segundo nível de abas, abaixo de outro: sem a cápsula e com o fundo discreto. */
  soft?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // No celular as abas rolam para o lado: a escolhida fica sempre à vista.
  useEffect(() => {
    const group = ref.current;
    const tab = group?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!group || !tab || group.scrollWidth <= group.clientWidth) return;
    group.scrollTo({
      left: tab.offsetLeft - (group.clientWidth - tab.offsetWidth) / 2,
      behavior: 'smooth',
    });
  }, [value]);

  return (
    <div
      ref={ref}
      role="group"
      aria-label={label}
      className={`relative flex w-fit max-w-full gap-1 overflow-x-auto overflow-y-hidden rounded-full [scrollbar-width:none] ${
        soft ? '' : 'rim border border-border bg-surface p-1'
      } ${className}`}
    >
      <SlidingPill
        className={soft ? 'inset-y-0 rim bg-surface-subtle' : 'inset-y-1 rim-accent bg-accent'}
      />
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(tab.value)}
            className={`relative flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[13px] font-medium whitespace-nowrap -outline-offset-2 transition-colors duration-200 md:h-9 ${
              active ? (soft ? 'text-text' : 'text-on-accent') : 'text-text-muted hover:text-text'
            }`}
          >
            {tab.label}
            {tab.count === undefined ? null : (
              <span
                className={`min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5 tabular-nums transition-colors duration-200 ${
                  active ? 'bg-white/20' : 'bg-surface-subtle'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** O total da aba escolhida: o valor em destaque e o que ele quer dizer. */
export function TabTotal({ value, children }: { value?: ReactNode; children: ReactNode }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 pt-3 pb-1 text-[13px] text-text-muted">
      {value ? <strong className="text-[18px] font-semibold text-text">{value}</strong> : null}
      {children}
    </p>
  );
}
