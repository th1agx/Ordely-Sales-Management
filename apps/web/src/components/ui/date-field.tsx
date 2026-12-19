'use client';

import { CalendarDays } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useState } from 'react';
import { DayPicker } from 'react-day-picker';
import { ptBR } from 'react-day-picker/locale';
import { buttonClass } from './button';
import { controlClass, FieldLabel } from './field';
import 'react-day-picker/style.css';

/** Datas circulam como `AAAA-MM-DD`; o meio-dia evita virar o dia pelo fuso. */
const toDate = (value: string) => (value ? new Date(`${value}T12:00:00`) : undefined);
const toValue = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
const shown = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' });

export function DateField({
  label,
  value,
  onChange,
  max,
  clearable = false,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max?: string;
  clearable?: boolean;
  required?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = toDate(value);
  const limit = toDate(max ?? '');
  const text = selected ? shown.format(selected) : 'Escolher data';
  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <FieldLabel hidden required={required}>
        {label}
      </FieldLabel>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger
          type="button"
          aria-label={`${label}: ${text}`}
          aria-description={required ? 'Obrigatório' : undefined}
          className={`${controlClass} flex items-center justify-between gap-2 text-left`}
        >
          <span className={`truncate ${selected ? '' : 'text-text-muted'}`}>{text}</span>
          <CalendarDays size={16} aria-hidden className="shrink-0 text-text-muted" />
        </Popover.Trigger>
        {/* Sem portal: dentro de uma folha, o calendário continua no escopo de foco dela. */}
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          aria-label={label}
          className="menu z-50 p-3"
        >
          <DayPicker
            mode="single"
            locale={ptBR}
            autoFocus
            // Seis semanas em todo mês: a altura não muda e o calendário não pula de lado.
            fixedWeeks
            selected={selected}
            defaultMonth={selected ?? limit}
            disabled={limit ? { after: limit } : []}
            onSelect={(date) => (date ? pick(toValue(date)) : setOpen(false))}
          />
          {clearable && selected ? (
            <button
              type="button"
              className={buttonClass('ghost', 'sm', 'mt-1 w-full')}
              onClick={() => pick('')}
            >
              Sem data
            </button>
          ) : null}
        </Popover.Content>
      </Popover.Root>
    </div>
  );
}
