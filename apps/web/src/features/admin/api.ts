import {
  type AdminContactInput,
  type AdminEntryInput,
  type AdminSubscriptionUpdate,
  adminAuditSchema,
  adminFinanceSchema,
  adminOverviewSchema,
  adminPlansSchema,
  type PlanCatalogDto,
  adminStoreDetailSchema,
  adminStoreListSchema,
  adminSubscriptionSchema,
  adminTechnicalSchema,
  adminUserListSchema,
} from '@ordely/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { api } from '@/lib/api';

export const adminApi = {
  /** Responde `403 ADMIN_MFA_REQUIRED` enquanto a sessão não tiver o segundo fator. */
  session: () => api.get('/admin/session', z.object({ email: z.string() })),
  overview: (days: number) => api.get(`/admin/overview?days=${days}`, adminOverviewSchema),
  stores: () => api.get('/admin/organizations', adminStoreListSchema),
  store: (id: string) => api.get(`/admin/organizations/${id}`, adminStoreDetailSchema),
  contact: (id: string, input: AdminContactInput) =>
    api.post(`/admin/organizations/${id}/contacts`, input),
  users: () => api.get('/admin/users', adminUserListSchema),
  technical: (days: number) => api.get(`/admin/technical?days=${days}`, adminTechnicalSchema),
  audit: () => api.get('/admin/audit', adminAuditSchema),
  plans: () => api.get('/admin/plans', adminPlansSchema),
  savePlans: (catalog: PlanCatalogDto) => api.put('/admin/plans', catalog),
  finance: () => api.get('/admin/finance', adminFinanceSchema),
  addEntry: (input: AdminEntryInput) => api.post('/admin/finance/entries', input),
  removeEntry: (id: string) => api.delete(`/admin/finance/entries/${id}`),
  update: async (organizationId: string, input: AdminSubscriptionUpdate) =>
    adminSubscriptionSchema.parse(await api.patch(`/admin/subscriptions/${organizationId}`, input)),
};

export const useStores = () =>
  useQuery({ queryKey: ['admin', 'stores'], queryFn: adminApi.stores });
export const useUsers = () => useQuery({ queryKey: ['admin', 'users'], queryFn: adminApi.users });
export const useOverview = (days: number) =>
  useQuery({
    queryKey: ['admin', 'overview', days],
    queryFn: () => adminApi.overview(days),
    placeholderData: keepPreviousData,
  });
export const useTechnical = (days: number) =>
  useQuery({
    queryKey: ['admin', 'technical', days],
    queryFn: () => adminApi.technical(days),
    placeholderData: keepPreviousData,
  });
export const useFinance = () =>
  useQuery({ queryKey: ['admin', 'finance'], queryFn: adminApi.finance });
export const useAudit = () =>
  useQuery({ queryKey: ['admin', 'audit'], queryFn: adminApi.audit, staleTime: 0 });

export const usePlans = () => useQuery({ queryKey: ['admin', 'plans'], queryFn: adminApi.plans });
