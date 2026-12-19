'use client';

import { Moon, Sun } from 'lucide-react';
import type { MouseEvent } from 'react';
import { toggleTheme } from '@/lib/theme';
import { messages } from '@/messages/pt-BR';

/**
 * Troca entre o tema claro e o escuro (DESIGN §2). Os dois desenhos estão sempre no botão e o CSS
 * mostra o do tema para onde ele leva: assim o servidor e o navegador desenham o mesmo.
 */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const { toLight, toDark } = messages.nav.theme;
  const onClick = ({ currentTarget, detail }: MouseEvent<HTMLButtonElement>) => {
    const box = currentTarget.getBoundingClientRect();
    // Pelo teclado (detail 0), a troca é imediata.
    toggleTheme(detail > 0 ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : undefined);
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex size-11 shrink-0 items-center justify-center rounded-full text-text-muted hover:text-text ${className}`}
    >
      <Sun size={18} aria-hidden className="light:hidden" />
      <Moon size={18} aria-hidden className="hidden light:block" />
      <span className="sr-only">
        <span className="light:hidden">{toLight}</span>
        <span className="hidden light:inline">{toDark}</span>
      </span>
    </button>
  );
}
