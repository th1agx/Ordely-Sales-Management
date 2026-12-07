import type { Metadata } from 'next';
import { SubscriptionsScreen } from '@/features/admin/stores-screens';

export const metadata: Metadata = { title: 'Console · Assinaturas' };

export default function Page() {
  return <SubscriptionsScreen />;
}
