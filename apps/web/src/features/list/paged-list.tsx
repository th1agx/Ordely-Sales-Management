'use client';

import { PAGE_SIZE } from '@ordely/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { type ReactNode, useEffect } from 'react';
import { EmptyState } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Pagination, pageRange, usePage } from '@/components/ui/pagination';
import { ListSkeleton } from '@/components/ui/record-list';
import { QueryState } from '@/features/settings/section';

interface Page<Item> {
  items: Item[];
  total: number;
}

export function usePagedList<Item>(
  queryKey: readonly unknown[],
  fetchPage: (offset: number) => Promise<Page<Item>>,
) {
  const [page, setPage] = usePage(JSON.stringify(queryKey));
  const query = useQuery({
    queryKey: [...queryKey, page],
    queryFn: () => fetchPage((page - 1) * PAGE_SIZE),
    placeholderData: keepPreviousData,
  });
  // Arquivar o último item de uma página a deixa vazia: volta-se uma.
  const emptied = page > 1 && !query.isPlaceholderData && query.data?.items.length === 0;
  useEffect(() => {
    if (emptied) setPage(page - 1);
  }, [emptied, page, setPage]);
  return {
    ...query,
    page,
    setPage: (next: number) => {
      setPage(next);
      window.scrollTo({ top: 0 });
    },
    items: query.data?.items,
    total: query.data?.total ?? 0,
  };
}

/** Carregamento, erro, vazio e as páginas de uma lista. */
export function PagedList<Item>({
  label,
  list,
  empty,
  firstUse,
  children,
}: {
  label: string;
  list: ReturnType<typeof usePagedList<Item>>;
  empty: ReactNode;
  /** No lugar de `empty` quando ainda não há nenhum registro (e não só nenhum no filtro). */
  firstUse?: ReactNode;
  children: (items: Item[]) => ReactNode;
}) {
  if (!list.items) {
    return list.error ? (
      <QueryState error={list.error} onRetry={() => list.refetch()} />
    ) : (
      <ListSkeleton />
    );
  }
  return (
    <>
      {list.isRefetchError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-3"
        >
          <p className="text-[13px] text-danger">
            Não foi possível atualizar {label}. Os dados exibidos podem estar desatualizados.
          </p>
          <Button size="sm" onClick={() => list.refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : null}
      <p role="status" className="sr-only">
        {list.isPlaceholderData ? `Atualizando ${label}…` : ''}
      </p>
      <div aria-busy={list.isPlaceholderData}>
        {list.total === 0 ? (
          list.isPlaceholderData ? (
            <ListSkeleton />
          ) : (
            (firstUse ?? <EmptyState>{empty}</EmptyState>)
          )
        ) : (
          children(list.items)
        )}
      </div>
      <Pagination
        label={label}
        range={pageRange(list.page, PAGE_SIZE, list.items.length, list.total)}
        total={list.total}
        hasNext={list.page * PAGE_SIZE < list.total}
        busy={list.isPlaceholderData}
        onChange={list.setPage}
      />
    </>
  );
}
