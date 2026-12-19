import { type ReactNode, Suspense } from 'react';
import { AppFrame } from '@/features/session/app-frame';

/**
 * Um `Suspense` só, que não se desmonta entre as telas: numa troca, a tela anterior fica até a nova
 * estar pronta. Com um em cada página, a primeira visita passava por uma tela vazia.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AppFrame>
      <Suspense>{children}</Suspense>
    </AppFrame>
  );
}
