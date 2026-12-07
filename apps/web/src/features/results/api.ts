import {
  type CurrencyRateInput,
  type ExchangeInput,
  type ExpenseInput,
  createdSchema,
  currencyRatesSchema,
  cycleResultSchema,
  expenseListSchema,
  orderResultSchema,
} from '@ordely/contracts';
import { api } from '@/lib/api';

// Começam por "purchasing" para serem relidos quando compras e pedidos mudam.
export const orderResultKey = (id: string, version: string) =>
  ['purchasing', 'order-result', id, version] as const;
export const cycleResultKey = (id: string) => ['purchasing', 'cycle-result', id] as const;
export const expensesKey = (month: string) => ['purchasing', 'expenses', month] as const;
export const RATES_KEY = ['purchasing', 'rates'] as const;

export const resultsApi = {
  order: (id: string) => api.get(`/orders/${id}/result`, orderResultSchema),
  cycle: (id: string) => api.get(`/purchase-cycles/${id}/result`, cycleResultSchema),
  expenses: (month: string) =>
    api.get(`/expenses${month ? `?month=${month}` : ''}`, expenseListSchema),
  addExpense: async (input: ExpenseInput, key: string) =>
    createdSchema.parse(await api.post('/expenses', input, { 'Idempotency-Key': key })),
  removeExpense: (id: string) => api.delete(`/expenses/${id}`),
  addExchange: async (cycleId: string, input: ExchangeInput, key: string) =>
    createdSchema.parse(
      await api.post(`/purchase-cycles/${cycleId}/exchanges`, input, { 'Idempotency-Key': key }),
    ),
  removeExchange: (id: string) => api.delete(`/exchanges/${id}`),
  rates: () => api.get('/currency-rates', currencyRatesSchema),
  setRate: (input: CurrencyRateInput) => api.put('/currency-rates', input),
};
