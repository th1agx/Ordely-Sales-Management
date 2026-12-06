import {
  type CancelOrderInput,
  ReturnOrderInput,
  type OrderFilter,
  type OrderInput,
  type OrderUpdate,
  type PaymentInput,
  type ReceiptInput,
  type RefundInput,
  type OrderNoteInput,
  orderHistorySchema,
  orderOverviewSchema,
  orderPageSchema,
  orderSchema,
  receiptSchema,
  type ResolveUnappliedInput,
} from '@ordely/contracts';
import { api } from '@/lib/api';

export const ORDERS_KEY = ['orders'] as const;
export const orderKey = (id: string) => ['orders', 'detail', id] as const;

const asOrder = async (request: Promise<unknown>) => orderSchema.parse(await request);
const once = (key: string) => ({ 'Idempotency-Key': key });

export const ordersApi = {
  list: (query: {
    filter?: OrderFilter;
    search?: string;
    customerId?: string;
    cursor?: number;
    limit?: number;
  }) => {
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(query)) {
      if (value) params.set(name, String(value));
    }
    return api.get(`/orders?${params}`, orderPageSchema);
  },
  overview: (customerId?: string) =>
    api.get(
      `/orders/overview${customerId ? `?customerId=${customerId}` : ''}`,
      orderOverviewSchema,
    ),
  get: (id: string) => api.get(`/orders/${id}`, orderSchema),
  history: (id: string) => api.get(`/orders/${id}/history`, orderHistorySchema),
  addNote: async (id: string, input: OrderNoteInput) =>
    orderHistorySchema.parse(await api.post(`/orders/${id}/notes`, input)),
  create: (input: OrderInput, key: string) => asOrder(api.post('/orders', input, once(key))),
  update: (id: string, input: OrderUpdate, version: string) =>
    asOrder(api.patch(`/orders/${id}`, input, { 'If-Match': version })),
  confirm: (id: string) => asOrder(api.post(`/orders/${id}/confirm`)),
  cancel: (id: string, input: CancelOrderInput) => asOrder(api.post(`/orders/${id}/cancel`, input)),
  giveBack: (id: string, input: ReturnOrderInput) =>
    asOrder(api.post(`/orders/${id}/returns`, input)),
  pay: (id: string, input: PaymentInput, key: string) =>
    asOrder(api.post(`/orders/${id}/payments`, input, once(key))),
  /** Um valor recebido de um cliente, repartido entre os pedidos dele com saldo. */
  receive: async (customerId: string, input: ReceiptInput, key: string) =>
    receiptSchema.parse(await api.post(`/customers/${customerId}/receipts`, input, once(key))),
  refund: (id: string, paymentId: string, input: RefundInput, key: string) =>
    asOrder(api.post(`/orders/${id}/payments/${paymentId}/refund`, input, once(key))),
  deliver: (id: string, items: { itemId: string; quantity: number }[], key: string) =>
    asOrder(api.post(`/orders/${id}/deliveries`, { items }, once(key))),
  revertDelivery: (id: string, deliveryId: string) =>
    asOrder(api.post(`/orders/${id}/deliveries/${deliveryId}/revert`)),
  release: (id: string, itemId: string, quantity: number) =>
    asOrder(api.post(`/orders/${id}/items/${itemId}/release`, { quantity })),
  useLeftovers: (id: string) => asOrder(api.post(`/orders/${id}/use-leftovers`)),
  resolveUnapplied: (id: string, input: ResolveUnappliedInput) =>
    asOrder(api.post(`/orders/${id}/unapplied-payments/resolve`, input)),
  removePayment: (id: string, paymentId: string) =>
    asOrder(api.delete(`/orders/${id}/payments/${paymentId}`)),
};
