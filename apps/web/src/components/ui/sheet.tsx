'use client';

import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { type Back, BackButton } from './back-button';
import { buttonClass } from './button';
import { RequiredNote } from './field';

const EXIT_MS = 140;

/**
 * Uma cópia inerte do que está saindo, que esmaece e some. Quem fecha a folha costuma
 * desmontá-la de uma vez, e sem a cópia ela sumiria sem saída.
 */
function leaveBehind(node: HTMLElement | null) {
  if (!node?.isConnected || node.dataset.state !== 'open') return;
  const ghost = node.cloneNode(true) as HTMLElement;
  // Os valores digitados não são atributos: sem isto, os campos saem vazios.
  const fields = node.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
  ghost
    .querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')
    .forEach((field, index) => {
      field.value = fields[index]?.value ?? '';
    });
  const scrollers = [node, ...node.querySelectorAll<HTMLElement>('*')];
  const offsets = scrollers.map((element) => element.scrollTop);
  for (const element of [ghost, ...ghost.querySelectorAll('*')]) element.removeAttribute('id');
  ghost.inert = true;
  ghost.setAttribute('aria-hidden', 'true');
  ghost.style.pointerEvents = 'none';
  ghost.classList.add('leaving');
  // Só depois do commit: no modo estrito o efeito se desfaz e refaz com a folha ainda na tela.
  queueMicrotask(() => {
    if (node.isConnected) return;
    document.body.append(ghost);
    [ghost, ...ghost.querySelectorAll<HTMLElement>('*')].forEach((element, index) => {
      if (offsets[index]) element.scrollTop = offsets[index];
    });
    const remove = () => ghost.remove();
    ghost.addEventListener('animationend', (event) => {
      if (event.target === ghost) remove();
    });
    window.setTimeout(remove, EXIT_MS + 100);
  });
}

/**
 * Folha inferior no mobile, painel lateral no desktop. O Radix cuida do foco e do Esc.
 * O cabeçalho tem um controle só: fechar ou, numa etapa interna, voltar.
 */
export function Sheet({
  open,
  title,
  description,
  back,
  onClose,
  footer,
  children,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  back?: Back | undefined;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  // A folha abre por código, sem gatilho: o foco volta para onde estava.
  const opener = useRef<HTMLElement | null>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  // Fechada com `open` falso, o Radix anima a saída sozinho; desmontada, sai a cópia.
  useLayoutEffect(
    () => () => {
      leaveBehind(overlay.current);
      leaveBehind(content.current);
    },
    [],
  );

  return (
    <Dialog.Root open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <Dialog.Portal>
        <Dialog.Overlay ref={overlay} className="overlay fixed inset-0 z-40" />
        <Dialog.Content
          ref={content}
          aria-describedby={undefined}
          onOpenAutoFocus={() => {
            opener.current = document.activeElement as HTMLElement | null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus();
          }}
          className="sheet fixed inset-x-0 bottom-0 z-40 flex max-h-[92dvh] flex-col rounded-t-lg border border-border-strong text-text md:inset-y-3 md:left-auto md:right-3 md:max-h-none md:w-[460px] md:rounded-lg"
        >
          <header className="flex items-center gap-3 border-b border-border px-5 py-3.5">
            {back ? <BackButton {...back} iconOnly /> : null}
            <div className="min-w-0 flex-1">
              <Dialog.Title className="text-[17px] font-semibold leading-6">{title}</Dialog.Title>
              {description ? (
                <p className="truncate text-[13px] text-text-muted">{description}</p>
              ) : null}
            </div>
            {back ? null : (
              <Dialog.Close aria-label="Fechar" className={buttonClass('ghost', 'icon')}>
                <X size={20} aria-hidden />
              </Dialog.Close>
            )}
          </header>
          {/* Rolável pelo teclado mesmo quando todos os campos estão travados. */}
          <div tabIndex={0} className="min-h-0 flex-1 overflow-y-auto px-5 py-4 -outline-offset-2">
            <RequiredNote className="mb-3" />
            {children}
          </div>
          {footer ? (
            <footer className="flex flex-wrap justify-end gap-2 border-t border-border px-5 pt-3.5 pb-[max(14px,env(safe-area-inset-bottom))] *:last:flex-1">
              {footer}
            </footer>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
