import type { OrganizationDto } from '@ordely/contracts';
import type { ReactNode } from 'react';
import { initialsOf } from '@/components/ui/initials';
import { StoreLogo } from '@/features/session/store-logo';
import { formatPhone } from '@/lib/format';

export const paperDate = (date: Date) =>
  date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

/**
 * Uma folha A4 para imprimir ou salvar em PDF (DESIGN §2, "Planilhas e papel"): a loja à esquerda,
 * o documento à direita e o conteúdo embaixo. Só aparece na impressão.
 */
export function Paper({
  store,
  title,
  lines,
  className = '',
  children,
  ...props
}: {
  store: OrganizationDto;
  title: string;
  /** Datas e situação do documento, abaixo do título. */
  lines: readonly string[];
  className?: string;
  children: ReactNode;
  'aria-label'?: string;
  'aria-hidden'?: boolean;
}) {
  const contact = [
    store.contactPhone ? formatPhone(store.contactPhone) : null,
    store.contactEmail,
  ].filter(Boolean);
  return (
    <section className={`paper hidden print:block ${className}`} {...props}>
      <header className="paper-head">
        <div className="flex min-w-0 items-center gap-3">
          <StoreLogo
            organization={store}
            className="h-14 w-14 shrink-0"
            fallback={
              <span aria-hidden className="paper-badge">
                {initialsOf(store.name)}
              </span>
            }
          />
          <div className="min-w-0">
            <p className="text-[14pt] font-semibold leading-tight">{store.name}</p>
            {store.address ? <p className="paper-muted">{store.address}</p> : null}
            {contact.length > 0 ? <p className="paper-muted">{contact.join(' · ')}</p> : null}
          </div>
        </div>
        <div className="max-w-[55%] text-right">
          <h1 className="text-[17pt] font-semibold leading-tight tracking-[-0.02em]">{title}</h1>
          {lines.map((line) => (
            <p key={line} className="paper-muted">
              {line}
            </p>
          ))}
        </div>
      </header>
      {children}
    </section>
  );
}

/** Os números principais do documento, numa faixa lilás. */
export function PaperFigures({
  figures,
}: {
  figures: readonly { label: string; value: ReactNode }[];
}) {
  return (
    <dl className="paper-figures">
      {figures.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
