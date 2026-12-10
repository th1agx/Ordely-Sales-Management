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
 * Os números de uma tela, sem caixa: uma faixa só, dividida por filetes verticais finos, com o
 * primeiro, o que mais importa, um pouco maior. No cabeçalho ficam dentro do roxo.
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
      className={`grid grid-cols-2 gap-x-5 gap-y-4 md:gap-x-8 lg:flex lg:items-stretch lg:gap-x-0 ${standalone ? 'mb-6' : 'figures relative'}`}
    >
      {figures.map((figure, index) => (
        <div
          key={index}
          className={`min-w-0 max-lg:[&:last-child:nth-child(odd)]:col-span-2 lg:flex lg:min-w-fit lg:flex-1 lg:flex-col lg:border-l lg:border-border lg:px-7 lg:first:border-l-0 lg:first:pl-0 lg:last:pr-0 ${
            figure.wide ? 'max-md:hidden' : ''
          }`}
        >
          <dt className="truncate text-[13px] text-text-muted first-letter:uppercase lg:w-0 lg:min-w-full">
            {figure.label}
          </dt>
          <dd className="font-display mt-0.5 whitespace-nowrap text-[18px] font-semibold leading-7 md:text-[22px] [div:first-child>&]:text-[22px] md:[div:first-child>&]:text-[30px] md:[div:first-child>&]:leading-9">
            {figure.value}
          </dd>
          {figure.note ? (
            // No celular a nota quebra de linha: cortada, ela perde a conta que explica o número.
            <dd className="text-[12px] text-text-muted lg:w-0 lg:min-w-full lg:truncate">
              {figure.note}
            </dd>
          ) : null}
          {figure.chart ? (
            <dd className="mt-2 max-md:hidden lg:mt-auto lg:pt-2">{figure.chart}</dd>
          ) : null}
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
