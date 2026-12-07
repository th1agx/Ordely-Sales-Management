import type { Metadata } from 'next';
import { OverviewScreen } from '@/features/admin/overview-screen';

export const metadata: Metadata = { title: 'Console · Visão geral' };

export default function Page() {
  return <OverviewScreen />;
}
