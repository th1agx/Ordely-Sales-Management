import type { OrderFilter, OrderOverviewDto } from '@ordely/contracts';
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import { ordersApi } from './api';

export const ORDERS_PAGE = 30;

/** Sem escolha, abre na primeira etapa que tem algo a fazer. */
export function firstStage(counts: OrderOverviewDto['counts']): OrderFilter {
  return (['ready', 'awaiting', 'to_receive'] as const).find((name) => counts[name] > 0) ?? 'all';
}

export const ordersOverview = (customerId?: string) =>
  queryOptions({
    queryKey: ['orders', 'overview', customerId ?? ''],
    queryFn: () => ordersApi.overview(customerId),
  });

export const ordersList = (filter: OrderFilter | undefined, term = '', customerId?: string) =>
  infiniteQueryOptions({
    queryKey: ['orders', 'list', filter, term, customerId ?? ''],
    queryFn: ({ pageParam }) =>
      ordersApi.list({
        filter: filter!,
        search: term,
        ...(customerId ? { customerId } : {}),
        ...(pageParam ? { cursor: pageParam } : {}),
        limit: ORDERS_PAGE,
      }),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
