import type { ReactNode } from 'react';
import { BrandMark } from './brand';
import { type Back, BackButton } from './ui/back-button';

/**
 * No celular, a seta de voltar fica ao lado do título; nas telas de primeiro nível, a marca ocupa
 * o lugar dela. No desktop, o voltar é o nome do destino acima do título.
 */
function Lead({ back }: { back: Back | undefined }) {
  if (back) {
    return (
      <span className="flex shrink-0 md:hidden">
        <BackButton {...back} iconOnly />
      </span>
    );
  }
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
  plain = false,
  meta,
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
  /** Sem a faixa: telas estreitas e centradas, como o preenchimento de um pedido. */
  plain?: boolean;
  /** Ao lado do título: a situação do registro. */
  meta?: ReactNode;
  /** O resto da identidade da tela, dentro da faixa: números, etapas, abas. */
  children?: ReactNode;
}) {
  const header = (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-3 pt-2 md:pt-1">
      <Lead back={back} />
      <div className="min-w-0 flex-1">
        {back ? (
          <div className="mb-2 hidden md:block">
            <BackButton {...back} />
          </div>
        ) : null}
        {/* O equilíbrio de linhas dos títulos (globals.css) vence `truncate` sem o `!`. */}
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
          <h1
            className={`font-display max-w-full truncate text-[22px] font-semibold leading-7 md:text-[26px] md:leading-9 ${
              oneLine ? 'max-md:truncate!' : ''
            }`}
          >
            {title}
          </h1>
          {meta}
        </div>
        {description ? <p className="truncate text-[13px] text-text-muted">{description}</p> : null}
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
    <div className={plain ? 'mb-2 md:mb-4' : 'band mb-4 pb-3 md:mb-6 md:pb-4'}>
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
 * até três apoios e as ações, entre dois filetes.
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
        <div className="mt-3 border-t border-border pt-2.5 md:mt-4 md:pt-4">
          <div className="flex flex-col gap-1.5 md:gap-3 xl:flex-row xl:items-end xl:justify-between xl:gap-6">
            {figure !== undefined ? (
              <p className="flex flex-wrap items-baseline gap-x-3">
                <span className="font-display text-[30px] font-semibold leading-9 md:text-[40px] md:leading-[48px]">
                  {figure}
                </span>
                <span className="text-[13px] text-text-muted">{caption}</span>
              </p>
            ) : null}
            {stats.length > 0 ? (
              <dl className="grid auto-cols-auto grid-flow-col divide-x divide-border border-t border-border pt-1.5 md:pt-3 xl:min-w-[460px] xl:auto-cols-[minmax(max-content,1fr)] xl:border-0 xl:pt-0">
                {stats.map((stat) => (
                  <div
                    key={stat.label}
                    className={`px-3 first:pl-0 ${stat.wide ? 'hidden md:block' : ''}`}
                  >
                    <dt className="text-[12px] text-text-muted">{stat.label}</dt>
                    {/* O valor não se separa do "≈" nem da moeda; quem quebra é o rótulo. */}
                    <dd className="whitespace-nowrap text-[14px] font-semibold md:text-[17px]">
                      {stat.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
          {children}
        </div>
      ) : null}
    </PageHeader>
  );
}

/** Seção com título, a unidade de composição das telas: um filete no alto, sem caixa. */
export function Panel({
  title,
  label,
  count,
  action,
  className = '',
  children,
}: {
  title: string;
  /** Nome da região, quando difere do título. */
  label?: string;
  count?: number | undefined;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={label ?? title} className={`min-w-0 border-t border-border ${className}`}>
      <header className="flex min-h-11 items-center justify-between gap-3">
        <h2 className="text-[14px] font-semibold">
          {title}
          {count === undefined ? null : (
            <span className="ml-2 font-mono text-[13px] font-normal text-text-muted">{count}</span>
          )}
        </h2>
        {action}
      </header>
      <div className="pb-2">{children}</div>
    </section>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="border-y border-border px-6 py-12 text-center text-text-muted">{children}</div>
  );
}
