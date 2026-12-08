import type { ReactNode } from 'react';

export interface KeyFigure {
  label: string;
  value: ReactNode;
  note?: ReactNode;
}

/**
 * Os números de uma ficha, numa linha dentro da faixa do cabeçalho. O primeiro é o que mais importa.
 */
export function KeyFigures({
  figures,
  standalone = false,
}: {
  figures: KeyFigure[];
  /** Fora da faixa, no corpo da tela: fecha embaixo com um filete. */
  standalone?: boolean;
}) {
  return (
    <dl
      className={`grid grid-cols-2 gap-y-3 lg:flex ${
        standalone
          ? 'mb-5 border-b border-border pb-4'
          : 'mt-3 border-t border-border pt-3 md:mt-4 md:pt-4'
      }`}
    >
      {figures.map((figure) => (
        <div
          key={figure.label}
          className="min-w-0 border-border px-4 odd:pl-0 even:border-l lg:border-l lg:px-6 lg:odd:pl-6 lg:first:border-l-0 lg:first:pl-0!"
        >
          <dt className="truncate text-[12px] text-text-muted">{figure.label}</dt>
          <dd className="font-display truncate text-[17px] font-semibold md:text-[20px] md:leading-8 md:[div:first-child>&]:text-[26px]">
            {figure.value}
          </dd>
          {figure.note ? (
            // No celular a nota quebra de linha: cortada, ela perde a conta que explica o número.
            <dd className="text-[12px] text-text-muted lg:truncate">{figure.note}</dd>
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
