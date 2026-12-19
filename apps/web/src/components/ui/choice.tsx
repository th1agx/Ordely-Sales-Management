'use client';

import { RadioGroup } from 'radix-ui';
import { FieldLabel } from './field';

/** Poucas opções à vista, escolhidas com um toque. */
export function ChoiceGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  stacked = false,
  required = false,
}: {
  label: string;
  value: T | null;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  /** Uma por linha, para frases. */
  stacked?: boolean;
  required?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel hidden required={required}>
        {label}
      </FieldLabel>
      <RadioGroup.Root
        aria-label={label}
        aria-required={required || undefined}
        value={value ?? ''}
        onValueChange={(next) => onChange(next as T)}
        className={`flex gap-2 ${stacked ? 'flex-col' : 'flex-wrap'}`}
      >
        {options.map((option) => (
          <RadioGroup.Item
            key={option.value}
            value={option.value}
            className={`min-h-11 border border-border-strong bg-surface px-4 text-[14px] font-medium hover:bg-surface-subtle data-[state=checked]:border-accent data-[state=checked]:bg-accent-subtle data-[state=checked]:text-text md:min-h-9 md:text-[13px] ${
              stacked ? 'rounded-sm py-2 text-left' : 'rounded-sm'
            }`}
          >
            {option.label}
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
    </div>
  );
}
