import type { ReactNode } from 'react';
import { BrandMark } from './brand';
import { type Back, BackButton } from './ui/back-button';
import { KeyFigures } from './ui/key-figures';

/** Antes do título: a seta de voltar ou, no celular, a marca nas telas de primeiro nível. */
function Lead({ back }: { back: Back | undefined }) {
  if (back) return <BackButton {...back} iconOnly />;
  return (
    <span className="flex shrink-0 md:hidden">
      <BrandMark size={30} />
    </span>
  );
}

/** Topo das telas: voltar, título, uma linha de contexto e as ações. */
export function PageHeader({
  title,
  back,
  description,
  actions,
  oneLine = false,
  fullActions = false,
  meta,
  mark,
  children,
}: {
  title: string;
  back?: Back;
  description?: ReactNode;
  actions?: ReactNode;
  /** Corta o título em vez de quebrar a linha, para a altura não depender do nome. */
  oneLine?: boolean;
  /** Nas fichas: no celular, as ações descem para uma linha própria e dividem a largura. */
  fullActions?: boolean;
  /** Antes do título, em telas largas: o logo da loja. */
  mark?: ReactNode;
  /** Ao lado do título: a situação do registro. */
  meta?: ReactNode;
  /** Números e etapas de um registro, logo abaixo do título. */
  children?: ReactNode;
}) {
  const header = (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-3 pt-2 md:pt-1">
      <Lead back={back} />
      {mark ? <span className="hidden shrink-0 md:flex">{mark}</span> : null}
      <div className="min-w-0 flex-1">
        {description ? <p className="truncate text-[13px] text-text-muted">{description}</p> : null}
        {/* O equilíbrio de linhas dos títulos (globals.css) vence `truncate` sem o `!`. */}
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
          <h1
            className={`font-display max-w-full truncate pr-1 text-[24px] font-medium leading-8 md:text-[34px] md:leading-10 ${
              oneLine ? 'max-md:truncate!' : ''
            }`}
          >
            {title}
          </h1>
          {meta}
        </div>
      </div>
      {actions ? (
        <div
          className={`flex flex-wrap items-center gap-2 ${fullActions ? 'max-md:basis-full max-md:*:flex-1' : ''}`}
        >
          {actions}
        </div>
      ) : null}
    </header>
  );
  return (
    <div className="mb-4 flex flex-col gap-4">
      {header}
      {children}
    </div>
  );
}

export interface Stat {
  label: string;
  value: ReactNode;
  /** Só em telas largas: no celular, o cabeçalho precisa ser curto. */
  wide?: boolean;
}

/**
 * Cabeçalho das telas de um registro (pedido, lista, sobras): o número que importa agora,
 * até três apoios e as ações.
 */
export function Summary({
  title,
  back,
  description,
  aside,
  figure,
  caption,
  stats = [],
  oneLine = false,
  children,
}: {
  title: string;
  back?: Back;
  description?: ReactNode;
  aside?: ReactNode;
  figure?: ReactNode;
  caption?: ReactNode;
  stats?: Stat[];
  oneLine?: boolean;
  children?: ReactNode;
}) {
  return (
    <PageHeader
      title={title}
      {...(back ? { back } : {})}
      description={description}
      actions={aside}
      oneLine={oneLine}
    >
      {figure !== undefined || stats.length > 0 ? (
        <KeyFigures
          figures={[
            ...(figure !== undefined ? [{ label: caption, value: figure }] : []),
            ...stats.map(({ label, value, wide }) => ({ label, value, wide: wide ?? false })),
          ]}
        />
      ) : null}
      {children}
    </PageHeader>
  );
}

/** Seção com título, a unidade de composição das telas: um painel de vidro. */
export function Panel({
  title,
  label,
  count,
  action,
  className = '',
  fill = false,
  required = false,
  children,
}: {
  title: string;
  /** Nome da região, quando difere do título. */
  label?: string;
  count?: number | undefined;
  action?: ReactNode;
  className?: string;
  /** O conteúdo ocupa a altura do painel, para alinhar com os vizinhos. */
  fill?: boolean;
  /** O painel precisa ser preenchido: asterisco no título. */
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={label ?? title}
      className={`glass pane min-w-0 ${fill ? 'flex flex-col' : ''} ${className}`}
    >
      <header className="mb-1 flex min-h-9 items-center justify-between gap-3">
        <h2 className="text-[14px] font-semibold">
          <span className={required ? 'is-required' : undefined}>{title}</span>
          {count === undefined ? null : (
            <span className="ml-2 font-mono text-[13px] font-normal text-text-muted">{count}</span>
          )}
        </h2>
        {action}
      </header>
      <div className={fill ? 'flex flex-1 flex-col' : undefined}>{children}</div>
    </section>
  );
}

/**
 * Lista sem nada: com `title`, diz o que está vazio, explica o que vai aparecer ali (`children`)
 * e oferece o próximo passo (`action`). Sem ele, só a frase, para filtros sem resultado.
 */
export function EmptyState({
  title,
  action,
  children,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="glass px-6 py-12 text-center text-text-muted md:py-16">
      {title ? <h2 className="font-display text-[17px] font-semibold text-text">{title}</h2> : null}
      {title ? (
        <div className="mx-auto mt-2 max-w-[52ch] text-[13px] leading-5">{children}</div>
      ) : (
        children
      )}
      {action ? (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">{action}</div>
      ) : null}
    </div>
  );
}
