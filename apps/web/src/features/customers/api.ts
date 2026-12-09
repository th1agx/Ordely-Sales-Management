import {
  type CustomerInput,
  type CustomerUpdate,
  customerActivitySchema,
  customerPageSchema,
  customerSchema,
} from '@ordely/contracts';
import { api } from '@/lib/api';

export type CustomerStatus = 'active' | 'owing' | 'archived';

export const customersApi = {
  list: (query: {
    status: CustomerStatus;
    search: string;
    offset?: number;
    limit?: number;
    sort?: 'name' | 'recent' | 'balance' | 'purchased';
  }) => {
    const params = new URLSearchParams({ status: query.status });
    if (query.search) params.set('search', query.search);
    if (query.offset) params.set('offset', String(query.offset));
    if (query.limit) params.set('limit', String(query.limit));
    if (query.sort) params.set('sort', query.sort);
    return api.get(`/customers?${params}`, customerPageSchema);
  },
  get: (id: string) => api.get(`/customers/${id}`, customerSchema),
  activity: (id: string) => api.get(`/customers/${id}/activity`, customerActivitySchema),
  withPhone: (phone: string) =>
    api.get(`/customers?${new URLSearchParams({ phone })}`, customerPageSchema),
  create: async (input: CustomerInput) => customerSchema.parse(await api.post('/customers', input)),
  update: async (id: string, input: CustomerUpdate) =>
    customerSchema.parse(await api.patch(`/customers/${id}`, input)),
  /** Apaga os dados pessoais a pedido do cliente (LGPD). Não tem volta. */
  anonymize: async (id: string) =>
    customerSchema.parse(await api.post(`/customers/${id}/anonymize`)),
};
