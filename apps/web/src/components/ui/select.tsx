'use client';

import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { Select as Primitive } from 'radix-ui';
import { controlClass, FieldLabel } from './field';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  /** Linha de apoio, só na lista aberta. */
  detail?: string;
}

/** O Radix não aceita opção com valor vazio: ela viaja com esta marca. */
const EMPTY = '__empty';
const scrollClass = 'flex h-7 items-center justify-center text-text-muted';

/** Lista suspensa do sistema. Teclado, digitação para saltar e leitura de tela pelo Radix. */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
  showLabel = false,
  required = false,
  className = '',
}: {
  /** Nome falado do controle; com `showLabel`, também o rótulo acima dele. */
  label: string;
  showLabel?: boolean;
  required?: boolean;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}) {
  const control = (
    <Primitive.Root
      value={value || EMPTY}
      disabled={disabled}
      onValueChange={(next) => onChange((next === EMPTY ? '' : next) as T)}
    >
      <Primitive.Trigger
        aria-label={label}
        aria-required={required || undefined}
        className={`${controlClass} flex items-center justify-between gap-2 text-left ${className}`}
      >
        <span className="truncate">
          <Primitive.Value>
            {options.find((option) => option.value === value)?.label}
          </Primitive.Value>
        </span>
        <Primitive.Icon>
          <ChevronDown size={16} aria-hidden className="shrink-0 text-text-muted" />
        </Primitive.Icon>
      </Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          position="popper"
          sideOffset={6}
          collisionPadding={12}
          className="menu z-50 max-h-[min(320px,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden"
        >
          <Primitive.ScrollUpButton className={scrollClass}>
            <ChevronUp size={16} aria-hidden />
          </Primitive.ScrollUpButton>
          <Primitive.Viewport className="p-1.5">
            {options.map((option) => (
              <Primitive.Item
                key={option.value || EMPTY}
                value={option.value || EMPTY}
                className="menu-item justify-between"
              >
                <span className="min-w-0">
                  <Primitive.ItemText>{option.label}</Primitive.ItemText>
                  {option.detail ? (
                    <span className="block text-xs text-text-muted">{option.detail}</span>
                  ) : null}
                </span>
                <span className="flex w-4 shrink-0 justify-center">
                  <Primitive.ItemIndicator>
                    <Check size={16} aria-hidden className="text-accent-text" />
                  </Primitive.ItemIndicator>
                </span>
              </Primitive.Item>
            ))}
          </Primitive.Viewport>
          <Primitive.ScrollDownButton className={scrollClass}>
            <ChevronDown size={16} aria-hidden />
          </Primitive.ScrollDownButton>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
  if (!showLabel) return control;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <FieldLabel hidden required={required}>
        {label}
      </FieldLabel>
      {control}
    </div>
  );
}
