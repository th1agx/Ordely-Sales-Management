import type { Metadata } from 'next';
import { FinanceScreen } from '@/features/admin/operation-screens';

export const metadata: Metadata = { title: 'Console · Financeiro' };

export default function Page() {
  return <FinanceScreen />;
}
