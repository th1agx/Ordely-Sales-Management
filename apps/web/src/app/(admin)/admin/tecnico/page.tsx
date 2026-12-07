import type { Metadata } from 'next';
import { TechnicalScreen } from '@/features/admin/operation-screens';

export const metadata: Metadata = { title: 'Console · Técnico' };

export default function Page() {
  return <TechnicalScreen />;
}
