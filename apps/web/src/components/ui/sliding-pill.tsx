'use client';

import { useLayoutEffect, useRef } from 'react';

const CHOSEN = ':scope > [aria-pressed="true"], :scope > [aria-current="page"]';

/**
 * O fundo da aba escolhida, que desliza de uma para a outra (DESIGN §8). Vai dentro do grupo das
 * abas, que precisa ser `relative`, e acha sozinho a escolhida. Só desenho.
 */
export function SlidingPill({ className }: { className: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const pill = ref.current;
    const group = pill?.parentElement;
    if (!pill || !group) return;
    const place = () => {
      const tab = group.querySelector<HTMLElement>(CHOSEN);
      pill.style.opacity = tab ? '1' : '0';
      if (!tab) return;
      pill.style.width = `${tab.offsetWidth}px`;
      pill.style.transform = `translateX(${tab.offsetLeft}px)`;
      // Na primeira vez ele já nasce no lugar; depois, desliza.
      if (!pill.dataset['placed']) {
        void pill.offsetWidth;
        pill.dataset['placed'] = '';
      }
    };
    place();
    const observer = new ResizeObserver(place);
    for (const tab of group.children) if (tab !== pill) observer.observe(tab);
    return () => observer.disconnect();
  });

  return (
    <span
      ref={ref}
      aria-hidden
      className={`sliding-pill pointer-events-none absolute left-0 rounded-full ${className}`}
    />
  );
}
