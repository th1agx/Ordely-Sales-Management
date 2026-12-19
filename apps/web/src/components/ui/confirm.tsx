'use client';

import { AlertDialog } from 'radix-ui';
import { type ReactNode, createContext, useCallback, useContext, useRef, useState } from 'react';
import { Button, buttonClass } from './button';

export interface Question {
  title: string;
  text?: ReactNode;
  /** O verbo da ação, repetido no botão. */
  confirm: string;
  /** Rótulo de desistir, quando "Cancelar" confundiria com a ação. */
  keep?: string;
}

type Ask = (question: Question) => Promise<boolean>;

const ConfirmContext = createContext<Ask | null>(null);

/** Confirmação de ações que não se desfazem, no lugar da janela do navegador. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [question, setQuestion] = useState<Question | null>(null);
  const answer = useRef<(value: boolean) => void>(undefined);
  const opener = useRef<HTMLElement | null>(null);

  const ask = useCallback<Ask>((next) => {
    answer.current?.(false);
    opener.current = document.activeElement as HTMLElement | null;
    setQuestion(next);
    return new Promise((resolve) => {
      answer.current = resolve;
    });
  }, []);

  function reply(value: boolean) {
    answer.current?.(value);
    answer.current = undefined;
    setQuestion(null);
  }

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <AlertDialog.Root open={question !== null} onOpenChange={(open) => !open && reply(false)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="overlay fixed inset-0 z-50" />
          <AlertDialog.Content
            {...(question?.text ? {} : { 'aria-describedby': undefined })}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              opener.current?.focus();
            }}
            className="dialog fixed left-1/2 top-1/2 z-50 w-[min(420px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border-strong p-5 text-text"
          >
            <AlertDialog.Title className="text-[17px] font-semibold leading-6">
              {question?.title}
            </AlertDialog.Title>
            {question?.text ? (
              <AlertDialog.Description className="mt-2 text-text-muted">
                {question.text}
              </AlertDialog.Description>
            ) : null}
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <AlertDialog.Cancel className={buttonClass('secondary')}>
                {question?.keep ?? 'Cancelar'}
              </AlertDialog.Cancel>
              <Button variant="destructive" onClick={() => reply(true)}>
                {question?.confirm}
              </Button>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): Ask {
  const ask = useContext(ConfirmContext);
  if (!ask) throw new Error('useConfirm must be used inside ConfirmProvider');
  return ask;
}
