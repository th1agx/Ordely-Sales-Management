'use client';

import { type CurrencyCode, money } from '@ordely/domain';
import { formatAmount } from '@/lib/format';
import { controlClass } from './field';

const SYMBOLS: Record<CurrencyCode, string> = {
  BRL: 'R$',
  USD: 'US$',
  EUR: '€',
  ARS: 'AR$',
  CNY: 'CN¥',
  PYG: '₲',
};

const MAX_DIGITS = 12;

/**
 * Os dígitos entram pela direita: um cursor no meio do número embaralharia o valor. Só a
 * seleção do campo inteiro é preservada, para digitar um valor novo por cima.
 */
function keepCaretAtEnd(input: HTMLInputElement) {
  const { selectionStart, selectionEnd, value } = input;
  if (selectionStart === 0 && selectionEnd === value.length) return;
  if (selectionStart !== value.length || selectionEnd !== value.length) {
    input.setSelectionRange(value.length, value.length);
  }
}

/** Entrada estilo caixa registradora: os dígitos entram pela direita. */
export function MoneyInput({
  value,
  currency,
  onChange,
  label,
  autoFocus = false,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  'aria-required': required,
}: {
  autoFocus?: boolean;
  /** Repassados pelo `Field`, que liga o erro ao campo. */
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  'aria-required'?: boolean;
  value: bigint;
  currency: CurrencyCode;
  onChange: (value: bigint) => void;
  label: string;
}) {
  return (
    <span className="relative flex items-center">
      <span
        aria-hidden
        className="pointer-events-none absolute left-3.5 text-[13px] text-text-muted"
      >
        {SYMBOLS[currency]}
      </span>
      <input
        aria-label={`${label} em ${currency}`}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        aria-required={required}
        autoFocus={autoFocus}
        inputMode="numeric"
        autoComplete="off"
        name={label}
        className={`${controlClass} pl-12 text-right font-mono`}
        value={formatAmount(money(value, currency))}
        onFocus={(event) => event.target.select()}
        onSelect={(event) => keepCaretAtEnd(event.currentTarget)}
        onKeyDown={(event) => keepCaretAtEnd(event.currentTarget)}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, '').slice(0, MAX_DIGITS);
          onChange(BigInt(digits || '0'));
        }}
      />
    </span>
  );
}
