'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

/**
 * O conteúdo de um grupo de abas: ao trocar, entra deslizando do lado da aba escolhida (DESIGN
 * §8). `index` é a posição dela; com `pending`, o conteúdo antigo esmaece e o novo só entra
 * quando chega. Nada é remontado, e com movimento reduzido a troca é direta.
 */
export function TabPanel({
  index,
  pending = false,
  className = '',
  children,
}: {
  index: number;
  pending?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useRef(index);

  useLayoutEffect(() => {
    if (pending || shown.current === index) return;
    const from = index > shown.current ? 16 : -16;
    // Enquanto a aba inicial ainda não foi decidida, não há troca a mostrar.
    const first = shown.current < 0;
    shown.current = index;
    if (first || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ref.current?.animate(
      [
        { opacity: 0, transform: `translateX(${from}px)` },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
  }, [index, pending]);

  return (
    <div ref={ref} className={`${pending ? 'opacity-40' : ''} ${className}`}>
      {children}
    </div>
  );
}
