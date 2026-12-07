import type { Metadata } from 'next';
import { AuditScreen } from '@/features/admin/operation-screens';

export const metadata: Metadata = { title: 'Console · Auditoria' };

export default function Page() {
  return <AuditScreen />;
}
