export type Theme = 'light' | 'dark';

export const THEME_COOKIE = 'ordely-theme';

/** A escolha guardada; sem ela, o tema segue o sistema (DESIGN §2). */
export function parseTheme(value: string | undefined): Theme | undefined {
  return value === 'light' || value === 'dark' ? value : undefined;
}

/** O contrário do que está na tela: a escolha da pessoa ou, sem ela, o tema do sistema. */
export function oppositeTheme(chosen: string | undefined, systemDark: boolean): Theme {
  const current = parseTheme(chosen) ?? (systemDark ? 'dark' : 'light');
  return current === 'dark' ? 'light' : 'dark';
}

/**
 * Aplica o tema na hora e o guarda por um ano, para o servidor já desenhar a próxima página. Com um
 * ponto de origem, o tema novo se abre em círculo a partir dele, onde o navegador permite.
 */
export function toggleTheme(origin?: { x: number; y: number }) {
  const root = document.documentElement;
  const next = oppositeTheme(
    root.dataset['theme'],
    window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  const apply = () => {
    root.dataset['theme'] = next;
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  };
  if (
    !origin ||
    !('startViewTransition' in document) ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    apply();
    return;
  }
  const { x, y } = origin;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document
    .startViewTransition(apply)
    .ready.then(() => {
      root.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        {
          duration: 520,
          easing: 'cubic-bezier(0.77, 0, 0.175, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      );
    })
    // Um segundo clique no meio da animação a interrompe; o tema já foi aplicado.
    .catch(() => {});
}
