import type { ReactNode } from 'react';

export interface KeyFigure {
  label: ReactNode;
  value: ReactNode;
  note?: ReactNode;
  /** Um desenho pequeno embaixo do número. */
  chart?: ReactNode;
  /** Só em telas largas: no celular, o cabeçalho precisa ser curto. */
  wide?: boolean;
}

/**
 * Os números de uma tela, um bloco cada, sobre o roxo do cabeçalho. O primeiro é o que mais
 * importa e é maior.
 */
export function KeyFigures({
  figures,
  standalone = false,
}: {
  figures: KeyFigure[];
  /** No corpo da tela, e não no cabeçalho. */
  standalone?: boolean;
}) {
  return (
    <dl
      className={`grid grid-cols-2 gap-2 md:gap-3.5 lg:flex lg:flex-wrap ${standalone ? 'mb-5' : 'figures relative'}`}
    >
      {figures.map((figure, index) => (
        <div
          key={index}
          className={`min-w-0 rounded-lg border border-border bg-surface px-4 py-3 md:px-5 md:py-4 max-lg:[&:last-child:nth-child(odd)]:col-span-2 lg:min-w-fit lg:flex-1 lg:first:flex-[1.4] ${
            figure.wide ? 'max-md:hidden' : ''
          }`}
        >
          <dt className="truncate text-[13px] text-text-muted first-letter:uppercase lg:w-0 lg:min-w-full">
            {figure.label}
          </dt>
          <dd className="font-display whitespace-nowrap text-[19px] font-semibold md:text-[26px] md:leading-9 md:[div:first-child>&]:text-[30px]">
            {figure.value}
          </dd>
          {figure.note ? (
            // No celular a nota quebra de linha: cortada, ela perde a conta que explica o número.
            <dd className="text-[12px] text-text-muted lg:w-0 lg:min-w-full lg:truncate">
              {figure.note}
            </dd>
          ) : null}
          {figure.chart ? <dd className="mt-2 max-md:hidden">{figure.chart}</dd> : null}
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
