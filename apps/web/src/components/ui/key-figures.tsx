import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Figure } from './figure';

export interface KeyFigure {
  label: ReactNode;
  value: ReactNode;
  note?: ReactNode;
  icon?: LucideIcon;
  /** Só em telas largas: no celular, o cabeçalho precisa ser curto. */
  wide?: boolean;
}

/**
 * Os números de um registro numa faixa baixa, cheia da cor do app (DESIGN §6): à esquerda, o que a
 * tela responde; à direita, os que o acompanham, todos na mesma linha.
 */
export function KeyFigures({ figures }: { figures: KeyFigure[] }) {
  return (
    <dl className="glass pane hero grid grid-cols-2 gap-x-4 gap-y-3 lg:flex lg:items-start lg:gap-10">
      {figures.map(({ label, value, note, wide }, index) => (
        <div
          key={index}
          className={`flex min-w-0 flex-col ${index === 0 ? 'max-lg:col-span-2 lg:mr-auto' : ''} ${
            wide ? 'max-md:hidden' : ''
          }`}
        >
          <dt className="truncate text-[12.5px] leading-5 text-text-muted first-letter:uppercase">
            {label}
          </dt>
          <dd
            className={`font-display whitespace-nowrap font-medium ${
              index === 0 ? 'text-[30px] leading-9' : 'text-[18px] leading-7'
            }`}
          >
            {typeof value === 'string' || typeof value === 'number' ? (
              <Figure text={String(value)} />
            ) : (
              value
            )}
          </dd>
          <dd className="text-[12px] leading-5 text-text-muted empty:hidden lg:truncate">{note}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Um número por painel, dois a dois: cada assunto no seu espaço, ao lado de um painel maior. */
export function FigureTiles({ figures }: { figures: KeyFigure[] }) {
  return (
    <dl className="grid flex-1 auto-rows-fr grid-cols-2 gap-4">
      {figures.map(({ label, value, note, icon: Icon }, index) => (
        <div
          key={index}
          className="glass lift pane flex min-w-0 flex-col [&:last-child:nth-child(odd)]:col-span-2"
        >
          <dt className="flex min-h-6 items-center justify-between gap-2 text-[13px]">
            <span className="truncate">{label}</span>
            {Icon ? <Icon size={16} aria-hidden className="shrink-0 text-text-muted" /> : null}
          </dt>
          <dd className="font-display mt-auto pt-2 whitespace-nowrap text-[20px] font-medium leading-8 md:text-[26px]">
            {typeof value === 'string' || typeof value === 'number' ? (
              <Figure text={String(value)} />
            ) : (
              value
            )}
          </dd>
          <dd className="min-h-5 text-[12px] text-text-muted">{note}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Rótulo e valor, um por linha: os dados de um cadastro. */
export function Facts({ facts }: { facts: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-border text-[13px]">
      {facts.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 py-2">
          <dt className="shrink-0 text-text-muted">{label}</dt>
          <dd className="min-w-0 break-words text-right">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
