import { queryOptions } from '@tanstack/react-query';
import { financeSchema } from '@ordely/contracts';
import { api } from '@/lib/api';

export const financeOf = (month: string) =>
  queryOptions({
    // Começa por "purchasing" para ser relido quando compras e pedidos mudam.
    queryKey: ['purchasing', 'finance', month],
    queryFn: () => api.get(`/finance?month=${month}`, financeSchema),
    staleTime: 0,
  });
