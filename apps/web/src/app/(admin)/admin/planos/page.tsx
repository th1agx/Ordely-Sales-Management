import type { Metadata } from 'next';
import { PlansScreen } from '@/features/admin/plans-screen';

export const metadata: Metadata = { title: 'Console · Planos' };

export default function Page() {
  return <PlansScreen />;
}
