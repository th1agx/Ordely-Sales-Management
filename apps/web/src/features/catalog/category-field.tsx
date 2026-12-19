'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Field, Input } from '@/components/ui/field';
import { Sheet } from '@/components/ui/sheet';
import { FormError } from '@/features/auth/auth-shell';
import { CATEGORIES_KEY, catalogApi } from './api';

/** Escolhe ou cria a categoria sem sair do cadastro do produto. */
export function CategoryField({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const categories = useQuery({ queryKey: CATEGORIES_KEY, queryFn: catalogApi.categories });
  const [creating, setCreating] = useState<string | null>(null);
  const selected = categories.data?.find((category) => category.id === value)?.name;

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-text">Categoria</span>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <Combobox
            label="Categoria"
            placeholder="Buscar ou criar"
            selected={selected}
            options={(categories.data ?? []).map(({ id, name }) => ({ id, label: name }))}
            onSelect={onChange}
            onCreate={setCreating}
          />
        </div>
        {value ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Tirar a categoria"
            onClick={() => onChange(null)}
          >
            <X size={16} aria-hidden />
          </Button>
        ) : null}
      </div>
      <FormError message={categories.error?.message} />
      {creating === null ? null : (
        <CategorySheet
          initialName={creating}
          onSaved={onChange}
          onClose={() => setCreating(null)}
        />
      )}
    </div>
  );
}

const CATEGORY_FORM = 'category-form';

/** A categoria nova, numa folha como os outros cadastros. */
function CategorySheet({
  initialName,
  onSaved,
  onClose,
}: {
  initialName: string;
  onSaved: (id: string) => void;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(initialName);
  const create = useMutation({
    mutationFn: catalogApi.createCategory,
    onSuccess: async (category) => {
      await queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY });
      onSaved(category.id);
      onClose();
    },
  });

  return (
    <Sheet
      open
      title="Nova categoria"
      onClose={onClose}
      footer={
        <Button
          type="submit"
          form={CATEGORY_FORM}
          variant="primary"
          disabled={create.isPending || !name.trim()}
        >
          {create.isPending ? 'Salvando…' : 'Salvar categoria'}
        </Button>
      }
    >
      <form
        id={CATEGORY_FORM}
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          // A folha fica dentro do formulário do produto: o envio não pode chegar até ele.
          event.preventDefault();
          event.stopPropagation();
          if (name.trim()) create.mutate(name.trim());
        }}
      >
        <Field label="Nome" required error={create.error?.message}>
          <Input
            autoComplete="off"
            maxLength={60}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
      </form>
    </Sheet>
  );
}
