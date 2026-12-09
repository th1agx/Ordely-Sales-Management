import type { ReactNode } from 'react';
import { Shimmer } from './loading';

export interface Column<Row> {
  header: string;
  cell: (row: Row) => ReactNode;
  /** Números ficam à direita, em fonte tabular. */
  numeric?: boolean;
}

/** Tabela no desktop e lista de duas linhas no celular; a linha inteira abre o registro. */
export function RecordList<Row extends { id: string }>({
  label,
  rows,
  columns,
  summary,
  onOpen,
}: {
  label: string;
  rows: Row[];
  /** A primeira coluna é o nome, e é o botão que abre a linha pelo teclado. */
  columns: Column<Row>[];
  summary: (row: Row) => {
    title: ReactNode;
    value?: ReactNode;
    meta: ReactNode;
    visual?: ReactNode;
  };
  onOpen: (row: Row) => void;
}) {
  return (
    <div>
      <ul aria-label={label} className="row-list cards md:hidden">
        {rows.map((row) => {
          const { title, value, meta, visual } = summary(row);
          return (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => onOpen(row)}
                className="flex min-h-18 w-full items-center gap-3 px-2 py-3 text-left transition-colors hover:bg-surface-subtle active:bg-surface-subtle"
              >
                {visual}
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex w-full items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-[15px] font-semibold">{title}</span>
                    {value ? <span className="shrink-0 font-mono text-[13px]">{value}</span> : null}
                  </span>
                  <span className="w-full truncate text-xs text-text-muted">{meta}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <table className="rows cards hidden w-full table-fixed text-left md:table">
        <caption className="sr-only">{label}</caption>
        {/* O nome de cada número vai embaixo dele: o cabeçalho fica para o leitor de tela. */}
        <thead className="sr-only">
          <tr>
            {columns.map((column, index) => (
              <th
                key={column.header}
                scope="col"
                className={`px-3 py-2.5 font-medium first:pl-4 last:pr-4 ${column.numeric ? 'text-right' : ''} ${
                  index === 0 ? (columns.length > 5 ? 'w-1/5' : 'w-1/3') : ''
                }`}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              onClick={() => onOpen(row)}
              className="cursor-pointer transition-colors hover:bg-surface-subtle focus-within:bg-surface-subtle"
            >
              {columns.map((column, index) => (
                <td
                  key={column.header}
                  className={`h-18 px-3 text-[13px] ${
                    column.numeric
                      ? 'whitespace-nowrap text-right font-mono text-[15px] font-semibold'
                      : 'truncate'
                  }`}
                >
                  {index === 0 ? (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpen(row);
                      }}
                      className="max-w-full truncate text-left font-medium"
                    >
                      {column.cell(row)}
                    </button>
                  ) : column.numeric ? (
                    <>
                      {column.cell(row)}
                      {column.cell(row) ? (
                        <span
                          aria-hidden
                          className="block text-xs font-normal text-text-muted lowercase"
                        >
                          {column.header}
                        </span>
                      ) : null}
                    </>
                  ) : (
                    column.cell(row)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Esqueleto no formato da lista; só aparece se a resposta demorar mais de 300 ms. */
export function ListSkeleton() {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className="skeleton divide-y divide-border border-y border-border"
    >
      {[60, 45, 70, 50, 65].map((width) => (
        <div key={width} className="flex h-16 items-center gap-4 md:h-12">
          <div className="flex flex-1 flex-col justify-center gap-2">
            <Shimmer className="h-3" width={`${width}%`} />
            <Shimmer className="h-2 md:hidden" width="25%" />
          </div>
          <Shimmer className="hidden h-3 md:block" width="4.5rem" />
        </div>
      ))}
    </div>
  );
}
