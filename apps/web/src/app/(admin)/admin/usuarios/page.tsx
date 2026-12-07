import type { Metadata } from 'next';
import { UsersScreen } from '@/features/admin/stores-screens';

export const metadata: Metadata = { title: 'Console · Usuários' };

export default function Page() {
  return <UsersScreen />;
}
