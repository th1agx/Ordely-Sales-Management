import { queryOptions } from '@tanstack/react-query';
import { catalogApi } from './api';

/** Quantos produtos há em cada situação. */
export const productCounts = (term = '', categoryId = '') =>
  queryOptions({
    queryKey: ['products', 'counts', term, categoryId],
    queryFn: async () => {
      const count = async (status: 'active' | 'inactive') =>
        (await catalogApi.products({ status, search: term, categoryId, limit: 1 })).total;
      const [active, inactive] = await Promise.all([count('active'), count('inactive')]);
      return { active, inactive };
    },
  });
