import type { Metadata } from 'next';
import { OrdersScreen } from '@/features/orders/orders-screen';
import { messages } from '@/messages/pt-BR';

export const metadata: Metadata = { title: messages.nav.orders };

export default function Page() {
  return <OrdersScreen />;
}
