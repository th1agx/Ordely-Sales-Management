import type { Metadata } from 'next';
import { CyclePage } from '@/features/purchasing/cycle-screen';

export const metadata: Metadata = { title: 'Lista de compras' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CyclePage key={id} param={id} />;
}
