import { type ReactNode, Suspense } from 'react';
import { LoginWorkshop, WorkshopBackdrop } from '@/features/auth/login-workshop';
import styles from '@/features/auth/login-workshop.module.css';

/**
 * O fundo e o gato ficam montados entre as telas de conta: só o formulário troca.
 * O `Suspense` é um só, aqui: um por página deixaria a tela sem formulário na primeira visita.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`ink-surface ${styles.shell}`}>
      <WorkshopBackdrop />
      <LoginWorkshop />
      <Suspense>{children}</Suspense>
    </div>
  );
}
