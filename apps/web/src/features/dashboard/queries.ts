import { queryOptions } from '@tanstack/react-query';
import { dashboardSchema, insightsSchema } from '@ordely/contracts';
import { api } from '@/lib/api';

// As chaves começam por "purchasing" para serem relidas quando compras e pedidos mudam.
export const dashboardOf = (month: string) =>
  queryOptions({
    queryKey: ['purchasing', 'dashboard', month],
    queryFn: () => api.get(`/dashboard?month=${month}`, dashboardSchema),
    staleTime: 0,
  });

export const insightsOf = (month: string) =>
  queryOptions({
    queryKey: ['purchasing', 'insights', month],
    queryFn: () => api.get(`/dashboard/insights?month=${month}`, insightsSchema),
    staleTime: 0,
  });
