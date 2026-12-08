import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { SectionSkeleton } from '@/components/ui/loading';

/**
 * Seção das Configurações: o assunto e o que ele muda à esquerda, os campos à direita. Em colunas
 * estreitas, um sobre o outro.
 */
export function Section({
  title,
  count,
  description,
  children,
}: {
  title: string;
  count?: number;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className="@container min-w-0 border-t border-border first:border-t-0"
    >
      <div className="py-4 @2xl:grid @2xl:grid-cols-[230px_minmax(0,1fr)] @2xl:gap-8 @2xl:py-6">
        <header className="mb-3 @2xl:mb-0">
          <h2 className="text-[14px] font-semibold">
            {title}
            {count === undefined ? null : (
              <span className="ml-2 font-mono text-[13px] font-normal text-text-muted">
                {count}
              </span>
            )}
          </h2>
          {description ? (
            <p className="mt-1 text-[13px] leading-5 text-text-muted">{description}</p>
          ) : null}
        </header>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
}

/**
 * O botão de salvar e o que ele tem a dizer: com mudanças, vira a ação principal e avisa que há
 * algo por salvar; depois de salvar, confirma no próprio lugar.
 */
export function SaveRow({
  label,
  dirty,
  pending,
  saved,
}: {
  label: string;
  dirty: boolean;
  pending: boolean;
  saved: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="submit" variant={dirty ? 'primary' : 'secondary'} disabled={pending || !dirty}>
        {pending ? 'Salvando…' : label}
      </Button>
      <span role="status" className="text-[13px]">
        {dirty ? (
          <span className="rise inline-block text-text-muted">Há alterações por salvar</span>
        ) : saved ? (
          <span className="rise inline-flex items-center gap-1.5 font-medium text-success">
            <Check size={15} strokeWidth={3} aria-hidden />
            Salvo
          </span>
        ) : null}
      </span>
    </div>
  );
}

/** Estados de carregamento e erro de uma lista. */
export function QueryState({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
  return error ? (
    <div className="flex flex-wrap items-center justify-between gap-2 py-3">
      <p role="alert" className="text-danger">
        {error.message}
      </p>
      <Button onClick={onRetry}>Tentar novamente</Button>
    </div>
  ) : (
    <SectionSkeleton />
  );
}
