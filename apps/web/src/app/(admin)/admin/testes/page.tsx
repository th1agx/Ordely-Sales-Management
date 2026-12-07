import type { Metadata } from 'next';
import { TrialsScreen } from '@/features/admin/stores-screens';

export const metadata: Metadata = { title: 'Console · Testes grátis' };

export default function Page() {
  return <TrialsScreen />;
}
