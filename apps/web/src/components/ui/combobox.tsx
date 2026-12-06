'use client';

import { searchKey } from '@ordely/domain';
import { Command } from 'cmdk';
import { ChevronsUpDown } from 'lucide-react';
import { Popover } from 'radix-ui';
import { type ReactNode, useState } from 'react';
import { controlClass } from './field';

export interface ComboboxOption {
  id: string;
  label: string;
  detail?: string;
  /** Antes do nome: a foto do produto. */
  lead?: ReactNode;
}

const MAX_RESULTS = 6;

const itemClass = 'menu-item justify-between data-[selected=true]:bg-accent-subtle';

/** Escolha com busca; a última opção cria um registro com o texto digitado. */
export function Combobox({
  label,
  placeholder,
  options,
  selected,
  onSelect,
  onCreate,
  onSearch,
  searching = false,
  defaultOpen = false,
  keepOpen = false,
  errorId,
  invalid = false,
}: {
  label: string;
  placeholder: string;
  options: ComboboxOption[];
  /** Nome do que está escolhido; sem ele, o botão mostra o convite a escolher. */
  selected?: string | undefined;
  onSelect: (id: string) => void;
  onCreate: (name: string) => void;
  /** Quando a busca é feita no servidor: as opções já chegam filtradas. */
  onSearch?: (query: string) => void;
  /** Resposta ainda a caminho: criar fica bloqueado, para não duplicar um registro. */
  searching?: boolean;
  defaultOpen?: boolean;
  /** Depois de escolher, a lista continua aberta e a busca esvazia: para adicionar vários. */
  keepOpen?: boolean;
  /** Liga um erro de validação ao botão e à busca quando a escolha é obrigatória. */
  errorId?: string;
  invalid?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(defaultOpen);

  const needle = searchKey(query);
  const matches = (
    onSearch
      ? options
      : options.filter((option) =>
          searchKey(`${option.label} ${option.detail ?? ''}`).includes(needle),
        )
  ).slice(0, MAX_RESULTS);
  const canCreate = needle !== '' && !options.some((option) => searchKey(option.label) === needle);

  function type(next: string) {
    setQuery(next);
    onSearch?.(next);
  }

  function change(next: boolean) {
    setOpen(next);
    if (!next) type('');
  }

  return (
    <Popover.Root open={open} onOpenChange={change}>
      <Popover.Trigger
        type="button"
        // O nome falado inclui o texto visível, para quem opera por voz (WCAG 2.5.3).
        aria-label={`${label}: ${selected ?? placeholder}`}
        aria-describedby={errorId}
        aria-invalid={invalid}
        className={`${controlClass} flex items-center justify-between gap-2 text-left`}
      >
        <span className={`truncate ${selected ? '' : 'text-text-muted'}`}>
          {selected ?? placeholder}
        </span>
        <ChevronsUpDown size={16} aria-hidden className="shrink-0 text-text-muted" />
      </Popover.Trigger>
      {/* Sem portal: dentro de uma folha, a lista continua no escopo de foco dela. */}
      <Popover.Content
        // Se a escolha levou o foco a outro campo, ele não volta ao botão.
        onCloseAutoFocus={(event) => {
          if (document.activeElement instanceof HTMLInputElement) event.preventDefault();
        }}
        align="start"
        sideOffset={0}
        // A lista abre por cima do botão: o campo de busca ocupa o lugar dele.
        className="menu z-50 w-[var(--radix-popover-trigger-width)] overflow-hidden data-[side=bottom]:-translate-y-[var(--radix-popover-trigger-height)] data-[side=top]:translate-y-[var(--radix-popover-trigger-height)]"
      >
        <Command shouldFilter={false} label={label} loop>
          <Command.Input
            aria-describedby={errorId}
            aria-invalid={invalid}
            value={query}
            onValueChange={type}
            placeholder={placeholder}
            className={`${controlClass} rounded-none! border-0 border-b shadow-none!`}
          />
          <Command.List className="max-h-64 overflow-y-auto p-1.5">
            {matches.length === 0 && !canCreate ? (
              // Como item desabilitado: uma lista de opções não pode ficar sem nenhuma.
              <Command.Item value="__hint" disabled className="px-3 py-2 text-text-muted">
                {searching ? 'Buscando…' : 'Digite para criar.'}
              </Command.Item>
            ) : null}
            {matches.map((option) => (
              <Command.Item
                key={option.id}
                value={option.id}
                className={itemClass}
                onSelect={() => {
                  onSelect(option.id);
                  if (keepOpen) type('');
                  else change(false);
                }}
              >
                {option.lead}
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {option.detail ? (
                  <span className="shrink-0 text-xs text-text-muted">{option.detail}</span>
                ) : null}
              </Command.Item>
            ))}
            {canCreate ? (
              <Command.Item
                value="__create"
                disabled={searching}
                className={`${itemClass} font-medium text-accent-text data-[disabled=true]:opacity-40`}
                onSelect={() => {
                  onCreate(query.trim());
                  if (keepOpen) type('');
                  else change(false);
                }}
              >
                Criar “{query.trim()}”
              </Command.Item>
            ) : null}
          </Command.List>
        </Command>
      </Popover.Content>
    </Popover.Root>
  );
}
