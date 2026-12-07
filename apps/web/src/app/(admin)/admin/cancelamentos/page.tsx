import type { Metadata } from 'next';
import { RiskScreen } from '@/features/admin/stores-screens';

export const metadata: Metadata = { title: 'Console · Cancelamentos' };

export default function Page() {
  return <RiskScreen />;
}
