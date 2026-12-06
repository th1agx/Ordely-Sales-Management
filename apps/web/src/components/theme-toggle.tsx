'use client';

import type { MouseEvent } from 'react';
import { toggleTheme } from '@/lib/theme';
import { messages } from '@/messages/pt-BR';

/**
 * Interruptor do modo escuro, desenhado como um pedaço de céu: o sol atravessa e vira lua. Quem
 * desenha o estado é o CSS, porque o servidor não sabe o tema do sistema.
 */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const { label, on, off } = messages.nav.theme;
  const onClick = ({ currentTarget, detail }: MouseEvent<HTMLButtonElement>) => {
    const sky = currentTarget.querySelector('.theme-sky')?.getBoundingClientRect();
    // Pelo teclado (detail 0), a troca é imediata.
    toggleTheme(
      detail > 0 && sky ? { x: sky.x + sky.width / 2, y: sky.y + sky.height / 2 } : undefined,
    );
  };
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className={`theme-toggle relative flex rounded-full pointer-coarse:before:absolute pointer-coarse:before:-inset-3 ${className}`}
    >
      <span aria-hidden className="theme-sky">
        <span className="theme-stars" />
        <span className="theme-cloud" />
        <span className="theme-orb" />
      </span>
      {/* Sem texto à vista: o nome e o estado ficam para o leitor de tela. */}
      <span className="sr-only">
        {label} <span className="dark:hidden">{off}</span>
        <span className="hidden dark:inline">{on}</span>
      </span>
    </button>
  );
}
