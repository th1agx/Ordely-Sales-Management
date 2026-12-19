'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef } from 'react';

const MOVE_MS = 260;
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
  color: string;
}

/** Os painéis à vista, sem os que estão dentro de outro. */
function panels(): Box[] {
  return [...document.querySelectorAll<HTMLElement>('#conteudo .glass')]
    .filter((panel) => !panel.parentElement?.closest('.glass'))
    .map((panel) => {
      const { left, top, width, height } = panel.getBoundingClientRect();
      return { left, top, width, height, color: getComputedStyle(panel).backgroundColor };
    })
    .filter(
      ({ left, top, width, height }) =>
        width > 0 && height > 0 && top + height > 0 && top < innerHeight && left < innerWidth,
    );
}

const look = ({ left, top, width, height, color }: Box) => ({
  backgroundColor: color,
  left: `${left}px`,
  top: `${top}px`,
  width: `${width}px`,
  height: `${height}px`,
});

/** Por quanto tempo uma tela que ainda carrega pode animar a chegada dos dados. */
const ARRIVAL_MS = 10_000;
/** Por quanto tempo os painéis antigos esperam por uma tela que ainda não tem nenhum. */
const HOLD_MS = 600;

/**
 * As cópias dos painéis, que se movem por trás do conteúdo. `glide` pode ser chamado de novo no meio
 * do caminho: elas seguem de onde estão para o novo destino, num movimento só.
 */
function createGhosts(main: HTMLElement) {
  let layer: HTMLDivElement | null = null;
  let timer = 0;

  const measure = () => {
    const moving = main.dataset['morphing'];
    delete main.dataset['morphing'];
    const boxes = panels();
    if (moving !== undefined) main.dataset['morphing'] = moving;
    return boxes;
  };
  const finish = () => {
    window.clearTimeout(timer);
    layer?.remove();
    layer = null;
    delete main.dataset['morphing'];
  };
  /** Onde os painéis estão agora aos olhos de quem vê. */
  const current = (): Box[] | null =>
    layer &&
    [...layer.children].map((ghost) => {
      const { left, top, width, height } = ghost.getBoundingClientRect();
      return { left, top, width, height, color: getComputedStyle(ghost).backgroundColor };
    });
  const glide = (origin: Box[]) => {
    const from = current() ?? origin;
    const to = measure();
    finish();
    if (from.length === 0) return;
    layer = document.createElement('div');
    layer.className = 'glass-ghosts';
    layer.setAttribute('aria-hidden', 'true');
    document.body.append(layer);
    for (let i = 0; i < Math.max(from.length, to.length); i++) {
      const ghost = document.createElement('div');
      ghost.className = 'glass';
      layer.append(ghost);
      const start = from[i];
      const end = to[i];
      Object.assign(ghost.style, look((end ?? start)!));
      // A tela nova ainda não chegou: os painéis antigos esperam por ela onde estão.
      if (to.length === 0) continue;
      // Quem sobra de um lado ou do outro só some ou só aparece, no próprio lugar.
      ghost.animate(
        start && end ? [look(start), look(end)] : { opacity: start ? [1, 0] : [0, 1] },
        { duration: MOVE_MS, easing: EASE, fill: 'forwards' },
      );
    }
    main.dataset['morphing'] = '';
    timer = window.setTimeout(finish, to.length === 0 ? HOLD_MS : MOVE_MS);
  };
  return { glide, measure, finish };
}

const appear = (element: Element) =>
  element.animate({ opacity: [0, 1] }, { duration: MOVE_MS - 40, delay: 40, fill: 'backwards' });

/**
 * A troca de tela (DESIGN §8), num movimento só: os painéis da tela anterior deslizam até o lugar
 * dos da nova e, enquanto isso, o conteúdo novo aparece por cima deles. No fim, os painéis de
 * verdade assumem no mesmo lugar e na mesma cor. Se a tela nova ainda carrega, eles vão para o
 * lugar do esqueleto e, quando os dados chegam, seguem para o definitivo. Com movimento reduzido,
 * a troca é direta.
 */
export function GlassMorph() {
  const pathname = usePathname();
  const before = useRef<Box[]>([]);
  const previous = useRef(pathname);

  // A tela antiga já saiu quando o endereço muda: as medidas são tiradas no gesto que navega.
  useEffect(() => {
    const measure = () => {
      before.current = panels();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Enter') measure();
    };
    document.addEventListener('click', measure, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('popstate', measure, true);
    return () => {
      document.removeEventListener('click', measure, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('popstate', measure, true);
    };
  }, []);

  useLayoutEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    // Daqui em diante, números e gráficos já nascem prontos: só a abertura do app os anima.
    document.documentElement.dataset['navigated'] = '';
    const from = before.current;
    before.current = [];
    const main = document.getElementById('conteudo');
    if (!main || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ghosts = createGhosts(main);
    if (main.firstElementChild) appear(main.firstElementChild);
    ghosts.glide(from);

    const loading = () => main.querySelector('.skeleton') !== null || panels().length === 0;
    if (!loading()) return ghosts.finish;

    let seen = ghosts.measure();
    let empty = seen.length === 0;
    let skeletons = main.querySelectorAll('.skeleton').length;
    const observer = new MutationObserver((changes) => {
      const left = main.querySelectorAll('.skeleton').length;
      const arrived = left < skeletons || (empty && panels().length > 0);
      skeletons = left;
      if (arrived) {
        ghosts.glide(empty ? from : seen);
        for (const { addedNodes } of changes) {
          for (const node of addedNodes) if (node instanceof Element) appear(node);
        }
        seen = ghosts.measure();
        empty = seen.length === 0;
      }
      if (!loading()) observer.disconnect();
    });
    observer.observe(main, { childList: true, subtree: true });
    const limit = window.setTimeout(() => observer.disconnect(), ARRIVAL_MS);
    return () => {
      observer.disconnect();
      window.clearTimeout(limit);
      ghosts.finish();
    };
  }, [pathname]);

  return null;
}
