'use client';

import type { CategoryDto } from '@ordely/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Input } from '@/components/ui/field';
import { Sheet } from '@/components/ui/sheet';
import { FormError } from '@/features/auth/auth-shell';
import { CATEGORIES_KEY, catalogApi } from './api';

export function CategoriesSheet({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const categories = useQuery({ queryKey: CATEGORIES_KEY, queryFn: catalogApi.categories });
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY }),
      queryClient.invalidateQueries({ queryKey: ['products'] }),
    ]);
  const [name, setName] = useState('');
  const create = useMutation({
    mutationFn: catalogApi.createCategory,
    onSuccess: async () => {
      setName('');
      await refresh();
    },
  });

  return (
    <Sheet open title="Categorias" onClose={onClose}>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) create.mutate(name.trim());
        }}
      >
        <Input
          aria-label="Nova categoria"
          placeholder="Nova categoria"
          maxLength={60}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Button type="submit" disabled={create.isPending || !name.trim()}>
          Criar
        </Button>
      </form>
      <FormError message={create.error?.message ?? categories.error?.message} />
      <ul className="mt-3 row-list">
        {categories.data?.map((category) => (
          <CategoryRow key={category.id} category={category} onChanged={refresh} />
        ))}
      </ul>
      {categories.data?.length === 0 ? (
        <p className="text-text-muted">Categorias agrupam a lista de compras.</p>
      ) : null}
    </Sheet>
  );
}

function CategoryRow({
  category,
  onChanged,
}: {
  category: CategoryDto;
  onChanged: () => Promise<unknown>;
}) {
  const ask = useConfirm();
  const [name, setName] = useState(category.name);
  const rename = useMutation({
    mutationFn: () => catalogApi.renameCategory(category.id, name.trim()),
    onSuccess: onChanged,
  });
  const remove = useMutation({
    mutationFn: () => catalogApi.removeCategory(category.id),
    onSuccess: onChanged,
  });
  const changed = name.trim() !== '' && name.trim() !== category.name;

  return (
    <li className="py-2">
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (changed) rename.mutate();
        }}
      >
        <Input
          aria-label={`Nome da categoria ${category.name}`}
          maxLength={60}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        {changed ? (
          <Button type="submit" disabled={rename.isPending}>
            Salvar
          </Button>
        ) : (
          <Button
            variant="danger"
            disabled={remove.isPending}
            onClick={async () => {
              const sure = await ask({
                title: `Remover “${category.name}”?`,
                text: 'Os produtos ficam sem categoria.',
                confirm: 'Remover categoria',
              });
              if (sure) remove.mutate();
            }}
          >
            Remover
          </Button>
        )}
      </form>
      <FormError message={rename.error?.message ?? remove.error?.message} />
    </li>
  );
}
