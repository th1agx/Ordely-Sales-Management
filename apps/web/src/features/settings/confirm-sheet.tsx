'use client';

import { AlertDialog } from 'radix-ui';
import { type ReactNode, useRef } from 'react';
import { Button, buttonClass } from '@/components/ui/button';
import { FormError } from '@/features/auth/auth-shell';

/** Confirmação que espera o servidor e mostra a recusa sem fechar. */
export function ConfirmSheet({
  title,
  confirmLabel,
  keepLabel = 'Cancelar',
  pending,
  error,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  confirmLabel: string;
  keepLabel?: string;
  pending: boolean;
  error?: string | undefined;
  onConfirm: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const opener = useRef<HTMLElement | null>(null);
  return (
    <AlertDialog.Root open onOpenChange={(open) => !open && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="overlay fixed inset-0 z-50" />
        <AlertDialog.Content
          onOpenAutoFocus={() => {
            opener.current = document.activeElement as HTMLElement | null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus();
          }}
          className="dialog fixed left-1/2 top-1/2 z-50 w-[min(420px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border-strong p-5 text-text"
        >
          <AlertDialog.Title className="text-[17px] font-semibold leading-6">
            {title}
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-text-muted">
            {children}
          </AlertDialog.Description>
          <FormError message={error} />
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialog.Cancel className={buttonClass('secondary')}>
              {keepLabel}
            </AlertDialog.Cancel>
            <Button variant="destructive" disabled={pending} onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
