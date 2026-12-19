'use client';

import { type ProductDto, productInputSchema } from '@ordely/contracts';
import type { CurrencyCode } from '@ordely/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Field, Input, Textarea } from '@/components/ui/field';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { useDebounced } from '@/features/list/use-filters';
import { useSession } from '@/features/session/session-gate';
import { currencyOptions } from '@/lib/currencies';
import { catalogApi } from './api';
import { CategoryField } from './category-field';
import { PhotoButton, PhotoField, savePhoto } from './photo-field';
import { type ProductValues, inputOf, valuesOf } from './product-values';

const FORM_ID = 'product-form';
const SUGGEST_AFTER = 3;

/**
 * Folha de cadastro e edição. Sem `product`, cria um novo; com `template`, o novo começa
 * como cópia de outro (cada variação é um produto).
 */
export function ProductForm({
  product,
  template,
  initialName,
  baseCurrency,
  onClose,
  onOpen,
  onCreated,
  onSaved,
}: {
  product: ProductDto | null;
  template?: ProductDto | undefined;
  /** O que foi digitado na busca, para o cadastro começar com o nome. */
  initialName?: string | undefined;
  baseCurrency: CurrencyCode;
  onClose: () => void;
  onOpen: (product: ProductDto) => void;
  onCreated?: (product: ProductDto) => void;
  /** Chamado ao salvar, ao criar e ao editar: um pedido aberto recebe o nome e o preço novos. */
  onSaved?: ((product: ProductDto) => void) | undefined;
}) {
  const queryClient = useQueryClient();
  const notify = useToast();
  const form = useForm<ProductValues>({
    defaultValues: {
      ...valuesOf(product ?? template ?? null, baseCurrency),
      ...(product || template || !initialName ? {} : { name: initialName }),
    },
  });
  const nextSku = useQuery({
    queryKey: ['products', 'next-sku'],
    queryFn: catalogApi.nextSku,
    enabled: !product,
    staleTime: 0,
  });
  const { errors, isDirty } = form.formState;
  const [photo, setPhoto] = useState<File | null>(null);

  const done = async (message: string) => {
    await queryClient.invalidateQueries({ queryKey: ['products'] });
    notify(message);
    onClose();
  };
  const save = useMutation({
    mutationFn: (values: ProductValues) => {
      const input = productInputSchema.parse(inputOf(values));
      return product
        ? catalogApi.updateProduct(product.id, input)
        : catalogApi.createProduct(input);
    },
    onSuccess: async (saved) => {
      // O produto novo precisa existir antes de receber a foto.
      let failed = '';
      if (!product && photo) {
        await savePhoto(saved.id, photo).catch((error: Error) => (failed = error.message));
      }
      await done(
        failed
          ? `Produto cadastrado, mas a foto não foi: ${failed}`
          : product
            ? 'Produto atualizado.'
            : `Produto cadastrado com o SKU ${saved.sku}.`,
      );
      if (!product) onCreated?.(saved);
      onSaved?.(saved);
    },
  });
  // Sugestão ao digitar, sem bloquear a criação (D9).
  const name = useDebounced(useWatch({ control: form.control, name: 'name' }).trim(), 300);
  const similar = useQuery({
    queryKey: ['products', 'similar', name],
    queryFn: () => catalogApi.products({ status: 'all', search: name, limit: 3 }),
    enabled: !product && name.length >= SUGGEST_AFTER,
  });
  const suggestions = product ? [] : (similar.data?.items ?? []);
  const costCurrency = useWatch({ control: form.control, name: 'costCurrency' });

  const { can } = useSession();
  const seesCost = can('cost.read');
  // Criar é de mais perfis que editar.
  const editable = product ? can('products.manage') : true;
  const title = !editable
    ? 'Produto'
    : product
      ? 'Editar produto'
      : template
        ? 'Duplicar produto'
        : 'Novo produto';
  const ask = useConfirm();
  /** Segue adiante se nada foi mudado, ou se a pessoa aceitar perder o que mudou. */
  const discarding = async (then: () => void) => {
    const sure =
      (!isDirty && !photo) ||
      (await ask({
        title: 'Descartar as alterações?',
        confirm: 'Descartar',
        keep: 'Continuar editando',
      }));
    if (sure) then();
  };

  return (
    <Sheet
      open
      title={title}
      onClose={() => void discarding(onClose)}
      footer={
        !editable ? null : (
          <Button type="submit" form={FORM_ID} variant="primary" disabled={save.isPending}>
            {save.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        )
      }
    >
      {product ? (
        <div className="mb-4">
          <PhotoField product={product} editable={editable} />
        </div>
      ) : (
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <PhotoButton
            label={photo ? 'Trocar foto' : 'Adicionar foto'}
            onPick={(file) => setPhoto(file)}
          />
          <span className="min-w-0 truncate text-xs text-text-muted">
            {photo ? photo.name : 'Opcional. Aparece nas listas de pedidos e de compras.'}
          </span>
        </div>
      )}
      <form
        id={FORM_ID}
        noValidate
        className="flex flex-col gap-3"
        onSubmit={form.handleSubmit((values) => save.mutate(values))}
      >
        <fieldset disabled={!editable} className="contents">
          <Field label="Nome" required={editable} error={errors.name?.message}>
            <Input
              autoComplete="off"
              aria-invalid={Boolean(errors.name)}
              {...form.register('name', {
                maxLength: { value: 160, message: 'Use no máximo 160 caracteres.' },
                validate: (value) => value.trim() !== '' || 'Informe um nome.',
              })}
            />
          </Field>
          <div role="status" className="empty:hidden">
            {suggestions.length > 0 ? (
              <div className="rounded-sm border border-border bg-surface-subtle p-2">
                <p className="px-1 text-xs text-text-muted">Já existem parecidos:</p>
                <ul>
                  {suggestions.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-sm px-1 text-left hover:bg-surface md:min-h-8"
                        onClick={() => onOpen(item)}
                      >
                        <span className="truncate">{item.name}</span>
                        <span className="shrink-0 font-mono text-xs text-text-muted">
                          {item.sku}
                          {item.active ? '' : ' (inativo)'}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
          <Field label="SKU" hint={product ? undefined : 'Preenchido automaticamente.'}>
            <Input readOnly className="font-mono" value={product?.sku ?? nextSku.data?.sku ?? ''} />
          </Field>
          <Controller
            control={form.control}
            name="price"
            render={({ field }) => (
              <Field label="Preço de venda sugerido">
                <MoneyInput
                  label="Preço de venda sugerido"
                  currency={baseCurrency}
                  value={field.value}
                  onChange={field.onChange}
                />
              </Field>
            )}
          />
          <div className={seesCost ? 'flex gap-2' : 'hidden'}>
            <div className="w-28 shrink-0">
              <Controller
                control={form.control}
                name="costCurrency"
                render={({ field }) => (
                  <Select
                    showLabel
                    label="Moeda do custo"
                    value={field.value}
                    options={currencyOptions}
                    onChange={field.onChange}
                  />
                )}
              />
            </div>
            <div className="min-w-0 flex-1">
              <Controller
                control={form.control}
                name="cost"
                render={({ field }) => (
                  <Field label="Custo estimado">
                    <MoneyInput
                      label="Custo estimado"
                      currency={costCurrency}
                      value={field.value}
                      onChange={field.onChange}
                    />
                  </Field>
                )}
              />
            </div>
          </div>
          <Controller
            control={form.control}
            name="categoryId"
            render={({ field }) => <CategoryField value={field.value} onChange={field.onChange} />}
          />
          <Field label="Marca">
            <Input autoComplete="off" maxLength={60} {...form.register('brand')} />
          </Field>
          <Field label="Descrição">
            <Textarea maxLength={1000} {...form.register('description')} />
          </Field>
        </fieldset>
        <FormError message={save.error?.message} />
      </form>
    </Sheet>
  );
}
