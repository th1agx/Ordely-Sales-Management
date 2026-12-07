import type { Metadata } from 'next';
import { StoresScreen } from '@/features/admin/stores-screens';

export const metadata: Metadata = { title: 'Console · Lojas' };

export default function Page() {
  return <StoresScreen />;
}
