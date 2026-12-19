import type { Permission } from '@ordely/domain';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { CATEGORIES_KEY, catalogApi } from '@/features/catalog/api';
import { productCounts } from '@/features/catalog/queries';
import { customersApi } from '@/features/customers/api';
import { customerCounts, firstStatus } from '@/features/customers/queries';
import { currentMonth } from '@/features/dashboard/months';
import { dashboardOf, insightsOf } from '@/features/dashboard/queries';
import { financeOf } from '@/features/finance/queries';
import { firstStage, ordersList, ordersOverview } from '@/features/orders/queries';
import { CYCLES_KEY, LEFTOVERS_KEY, purchasingApi } from '@/features/purchasing/api';

const PAUSE_MS = 250;

/** O que cada aba pede ao abrir, na ordem do menu. As chaves são as das próprias telas. */
function steps(client: QueryClient, can: (permission: Permission) => boolean) {
  const month = currentMonth();
  const buying = can('purchasing');
  const finance = can('finance.read');
  return [
    async () => {
      const { counts } = await client.fetchQuery(ordersOverview());
      await client.prefetchInfiniteQuery(ordersList(firstStage(counts)));
    },
    async () => {
      const status = firstStatus(await client.fetchQuery(customerCounts()));
      await client.prefetchQuery({
        queryKey: ['customers', 'list', status, '', 'name', 1],
        queryFn: () => customersApi.list({ status, search: '', sort: 'name', offset: 0 }),
      });
    },
    async () => {
      await Promise.all([
        client.prefetchQuery({
          queryKey: ['products', 'list', 'active', '', '', 'name', 1],
          queryFn: () =>
            catalogApi.products({
              status: 'active',
              search: '',
              categoryId: '',
              sort: 'name',
              offset: 0,
            }),
        }),
        client.prefetchQuery(productCounts()),
        client.prefetchQuery({ queryKey: CATEGORIES_KEY, queryFn: catalogApi.categories }),
      ]);
    },
    ...(buying
      ? [
          () => client.prefetchQuery({ queryKey: CYCLES_KEY, queryFn: purchasingApi.cycles }),
          () => client.prefetchQuery({ queryKey: LEFTOVERS_KEY, queryFn: purchasingApi.leftovers }),
        ]
      : []),
    ...(finance ? [() => client.prefetchQuery(financeOf(month))] : []),
    () => client.prefetchQuery(dashboardOf(month)),
    ...(finance ? [() => client.prefetchQuery(insightsOf(month))] : []),
  ];
}

/**
 * Na abertura do app, busca o que as outras abas mostram primeiro, uma de cada vez e só quando a
 * tela aberta já terminou de carregar: a primeira visita a cada aba encontra os dados prontos. Uma
 * falha aqui não aparece; a própria tela pede de novo ao abrir.
 */
export function useWarmUp(can: (permission: Permission) => boolean) {
  const client = useQueryClient();
  useEffect(() => {
    let stopped = false;
    const pause = () => new Promise((resolve) => window.setTimeout(resolve, PAUSE_MS));
    void (async () => {
      for (const step of steps(client, can)) {
        do await pause();
        while (!stopped && client.isFetching() > 0);
        if (stopped) return;
        await step().catch(() => {});
      }
    })();
    return () => {
      stopped = true;
    };
    // Uma vez por abertura: trocar de loja ou de perfil recarrega a página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);
}
