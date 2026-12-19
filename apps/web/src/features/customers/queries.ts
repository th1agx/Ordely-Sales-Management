import { queryOptions } from '@tanstack/react-query';
import { type CustomerStatus, customersApi } from './api';

/** Quantos clientes há em cada situação. */
export const customerCounts = (term = '') =>
  queryOptions({
    queryKey: ['customers', 'counts', term],
    retry: 1,
    queryFn: async () => {
      const count = async (status: CustomerStatus) =>
        (await customersApi.list({ status, search: term, limit: 1 })).total;
      const [owing, active, archived] = await Promise.all([
        count('owing'),
        count('active'),
        count('archived'),
      ]);
      return { owing, active, archived };
    },
  });

/** Sem escolha, quem deve vem primeiro. */
export const firstStatus = (counts: { owing: number }): CustomerStatus =>
  counts.owing > 0 ? 'owing' : 'active';
