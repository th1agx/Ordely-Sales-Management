import type { Metadata } from 'next';
import { ResetPasswordForm } from '@/features/auth/reset-password-form';

export const metadata: Metadata = { title: 'Nova senha' };

export default function Page() {
  return <ResetPasswordForm />;
}
