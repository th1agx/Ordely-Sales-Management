import { type RefObject, useLayoutEffect } from 'react';

/** Quanto tempo a folha que saiu ainda vale como ponto de partida da próxima. */
const FRESH_MS = 1000;
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

let left: { sheet: HTMLElement; ghost: HTMLElement; height: number; at: number } | null = null;

/** Uma cópia só para os olhos: sem nomes, rótulos ou foco que confundam leitores de tela. */
function ghostOf(content: HTMLElement) {
  const ghost = content.cloneNode(true) as HTMLElement;
  const typed = content.querySelectorAll('input');
  ghost.querySelectorAll('input').forEach((input, i) => {
    input.value = typed[i]?.value ?? '';
    input.removeAttribute('name');
  });
  for (const label of ghost.querySelectorAll('label')) {
    const box = document.createElement('div');
    box.className = label.className;
    box.append(...label.childNodes);
    label.replaceWith(box);
  }
  for (const element of ghost.querySelectorAll('[id], [role], [aria-label]')) {
    for (const name of ['id', 'role', 'aria-label']) element.removeAttribute(name);
  }
  ghost.setAttribute('aria-hidden', 'true');
  ghost.inert = true;
  Object.assign(ghost.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
  return ghost;
}

/** Título, descrição e cada bloco do formulário, na ordem em que entram. */
function blocks(content: HTMLElement) {
  return [...content.querySelectorAll<HTMLElement>(':scope > :not(div), :scope > div > *')].flatMap(
    (block) => (block.matches('form') ? ([...block.children] as HTMLElement[]) : [block]),
  );
}

/**
 * A troca entre telas de conta: o formulário antigo sai para um lado, o novo entra pelo outro, e a
 * altura acompanha. `back` inverte o lado. Com movimento reduzido, só esmaece.
 */
export function useSheetSwap(ref: RefObject<HTMLElement | null>, back: boolean) {
  useLayoutEffect(() => {
    const sheet = ref.current;
    const content = sheet?.querySelector<HTMLElement>('[data-swap]');
    if (!sheet || !content) return;
    const previous = left;
    left = null;
    if (previous && previous.sheet !== sheet && performance.now() - previous.at < FRESH_MS) {
      const shift = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 0
        : back
          ? -1
          : 1;
      const { ghost } = previous;
      const arriving = blocks(content);
      content.append(ghost);
      ghost
        .animate(
          [
            { opacity: 1, transform: 'none' },
            { opacity: 0, transform: `translateX(${-40 * shift}px)` },
          ],
          { duration: 180, easing: 'ease-out', fill: 'forwards' },
        )
        .finished.catch(() => {})
        .finally(() => ghost.remove());
      arriving.forEach((block, i) => {
        block.animate(
          [
            { opacity: 0, transform: `translateX(${56 * shift}px)` },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 420, delay: 60 + i * 20, easing: EASE, fill: 'backwards' },
        );
      });
      const height = sheet.offsetHeight;
      if (shift !== 0 && height !== previous.height) {
        sheet.animate(
          [
            { height: `${previous.height}px`, minHeight: '0' },
            { height: `${height}px`, minHeight: '0' },
          ],
          { duration: 420, easing: EASE },
        );
      }
    }
    return () => {
      left = {
        sheet,
        ghost: ghostOf(content),
        height: sheet.offsetHeight,
        at: performance.now(),
      };
    };
  }, [ref, back]);
}
