'use client';

import { Search } from 'lucide-react';
import {
  type ComponentProps,
  type ReactElement,
  type ReactNode,
  type TextareaHTMLAttributes,
  cloneElement,
  isValidElement,
  useId,
} from 'react';

/** 16 px no mobile evita o zoom automático do iOS ao focar o campo. */
export const controlClass =
  'control h-11 w-full min-w-0 rounded-sm border border-border-strong rim bg-surface px-3.5 text-[16px] text-text placeholder:text-text-muted md:h-10 md:text-[14px]';

/**
 * Rótulo acima, ajuda abaixo; o erro toma o lugar da ajuda, marca o campo e fica ligado a ele,
 * para o leitor de tela dizer o que fazer ao chegar no campo (WCAG 3.3.1).
 */
export function Field({
  label,
  hint,
  error,
  required = false,
  extra,
  children,
}: {
  label: string;
  /** Controles sobre o campo (mostrar a senha, um atalho no rótulo), fora do nome dele. */
  extra?: ReactNode;
  /** Sem ele não dá para salvar: o rótulo ganha um asterisco (DESIGN §6). */
  required?: boolean;
  hint?: ReactNode;
  error?: string | null | undefined;
  children: ReactNode;
}) {
  const id = useId();
  const note = error ? (
    <span id={id} className="text-[13px] text-danger">
      {error}
    </span>
  ) : hint ? (
    <span id={id} className="text-xs text-text-muted">
      {hint}
    </span>
  ) : null;
  const control =
    (note || required) && isValidElement(children)
      ? cloneElement(children as ReactElement<Record<string, unknown>>, {
          ...(required ? { 'aria-required': true } : {}),
          ...(note
            ? {
                'aria-describedby': [
                  (children.props as Record<string, unknown>)['aria-describedby'],
                  id,
                ]
                  .filter(Boolean)
                  .join(' '),
              }
            : {}),
          ...(error ? { 'aria-invalid': true } : {}),
        })
      : children;
  // A ajuda e o erro ficam fora do rótulo: dentro dele, entrariam no nome do campo e seriam lidos
  // duas vezes, no nome e na descrição.
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="relative">
        <label className="flex min-w-0 flex-col gap-1.5">
          <FieldLabel required={required}>{label}</FieldLabel>
          {control}
        </label>
        {extra}
      </div>
      {note}
    </div>
  );
}

export function FieldLabel({
  required = false,
  hidden = false,
  children,
}: {
  required?: boolean;
  /** Quando o controle já diz o próprio nome ao leitor de tela. */
  hidden?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      aria-hidden={hidden || undefined}
      className={`text-[13px] font-medium text-text ${required ? 'is-required' : ''}`}
    >
      {children}
    </span>
  );
}

/** A legenda do asterisco. Só aparece quando há campo obrigatório ao lado dela (globals.css). */
export function RequiredNote({ className = '' }: { className?: string }) {
  return (
    <p className={`required-note text-xs text-text-muted ${className}`}>
      <span className="text-accent-text">*</span> Campo obrigatório
    </p>
  );
}

export function Input({ className = '', ...props }: ComponentProps<'input'>) {
  return <input className={`${controlClass} ${className}`} {...props} />;
}

export function SearchField({
  label,
  full = false,
  ...props
}: ComponentProps<'input'> & {
  label: string;
  /** Ocupa a largura da lista, em vez da largura fixa das barras de filtro. */
  full?: boolean;
}) {
  return (
    <label className={`relative flex min-w-0 items-center ${full ? 'w-full' : 'sm:w-72'}`}>
      <Search
        size={16}
        aria-hidden
        className="pointer-events-none absolute left-4 text-text-muted"
      />
      <Input
        type="search"
        aria-label={label}
        placeholder={`${label}…`}
        autoComplete="off"
        spellCheck={false}
        className="rounded-full! pl-11"
        {...props}
      />
    </label>
  );
}

export function Textarea({
  className = '',
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} className={`${controlClass} h-auto! py-2.5 ${className}`} {...props} />;
}
