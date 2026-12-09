'use client';

import type { ProductDto } from '@ordely/contracts';
import { type CurrencyCode, isCurrencyCode, money } from '@ordely/domain';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { KeyFigures } from '@/components/ui/key-figures';
import { ProductPhoto } from '@/components/ui/product-photo';
import { SearchField } from '@/components/ui/field';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { RecordList } from '@/components/ui/record-list';
import { Select } from '@/components/ui/select';
import { PagedList, usePagedList } from '@/features/list/paged-list';
import { useFilters, useSearchShortcut } from '@/features/list/use-filters';
import { useSession } from '@/features/session/session-gate';
import { formatMoney } from '@/lib/format';
import { messages } from '@/messages/pt-BR';
import { CATEGORIES_KEY, catalogApi } from './api';
import { CategoriesSheet } from './categories-sheet';
import { ProductForm } from './product-form';

const amount = (amountMinor: string, currency: string) =>
  isCurrencyCode(currency) ? formatMoney(money(BigInt(amountMinor), currency)) : '';

const SORTS = [
  { value: 'name', slug: '', label: 'Nome' },
  { value: 'newest', slug: 'novos', label: 'Mais novos' },
  { value: 'price_desc', slug: 'maior-preco', label: 'Maior preço' },
  { value: 'price_asc', slug: 'menor-preco', label: 'Menor preço' },
] as const;

export function ProductsScreen() {
  const { organization, can } = useSession();
  const creating = can('products.create');
  const managing = can('products.manage');
  const baseCurrency = organization.baseCurrency as CurrencyCode;
  const { params, set, search, setSearch, term } = useFilters();
  const searchRef = useSearchShortcut();
  const status = params.get('situacao') === 'inativos' ? 'inactive' : 'active';
  const categoryId = params.get('categoria') ?? '';
  const sort = SORTS.find((option) => option.slug === params.get('ordem'))?.value ?? 'name';
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const open = (product: ProductDto) => router.push(`/produtos/${product.number}`);
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  const categories = useQuery({ queryKey: CATEGORIES_KEY, queryFn: catalogApi.categories });
  const list = usePagedList(['products', 'list', status, term, categoryId, sort], (offset) =>
    catalogApi.products({ status, search: term, categoryId, sort, offset }),
  );
  const counts = useQuery({
    queryKey: ['products', 'counts', term, categoryId],
    queryFn: async () => {
      const [active, inactive] = await Promise.all(
        (['active', 'inactive'] as const).map((value) =>
          catalogApi.products({ status: value, search: term, categoryId, limit: 1 }),
        ),
      );
      return { active: active!.total, inactive: inactive!.total };
    },
  });

  const price = (product: ProductDto) =>
    product.suggestedPriceMinor ? amount(product.suggestedPriceMinor, baseCurrency) : '';
  const cost = (product: ProductDto) =>
    product.estimatedCost
      ? `≈ ${amount(product.estimatedCost.amountMinor, product.estimatedCost.currency)}`
      : '';
  const filtered = Boolean(term || categoryId);
  const hasCategories = Boolean(categories.data?.length);

  return (
    <>
      <PageHeader
        title={messages.nav.products}
        fullActions
        description={
          counts.data
            ? `${counts.data.active} ${filtered ? 'encontrados' : 'produtos ativos'}`
            : undefined
        }
        actions={
          <>
            {managing ? (
              <Button aria-label="Gerenciar categorias" onClick={() => setCategoriesOpen(true)}>
                Categorias
              </Button>
            ) : null}
            {creating ? (
              <Button variant="primary" onClick={() => setAdding(true)}>
                Novo produto
              </Button>
            ) : null}
          </>
        }
      >
        {counts.data && !filtered ? (
          <KeyFigures
            figures={[
              { label: 'Ativos', value: counts.data.active, note: 'disponíveis para vender' },
              { label: 'Inativos', value: counts.data.inactive, note: 'fora das listas' },
              {
                label: 'Categorias',
                value: categories.data?.length ?? '–',
                note: 'para agrupar produtos',
              },
            ]}
          />
        ) : null}
      </PageHeader>
      <div className="min-w-0">
        <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:items-center">
          <SearchField
            ref={searchRef}
            label="Buscar por nome ou SKU"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {hasCategories ? (
            <Select
              label="Categoria"
              className="lg:w-56!"
              value={categoryId}
              options={[
                { value: '', label: 'Todas as categorias' },
                ...(categories.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
              ]}
              onChange={(value) => set('categoria', value)}
            />
          ) : null}
          {/* Numa busca, a ordem é a de semelhança. */}
          {term ? null : (
            <Select
              label="Ordenar"
              className="lg:w-44!"
              value={sort}
              options={SORTS.map(({ value, label }) => ({ value, label }))}
              onChange={(value) =>
                set('ordem', SORTS.find((option) => option.value === value)!.slug)
              }
            />
          )}
          <div className="min-w-0 lg:ml-auto">
            <FilterTabs
              label="Situação"
              value={status}
              onChange={(value) => set('situacao', value === 'inactive' ? 'inativos' : '')}
              options={[
                { value: 'active', label: 'Ativos', count: counts.data?.active ?? 0 },
                { value: 'inactive', label: 'Inativos', count: counts.data?.inactive ?? 0 },
              ]}
            />
          </div>
        </div>
        <PagedList
          label="produtos"
          list={list}
          empty={
            filtered ? (
              <>
                <p>Nenhum produto com esses filtros.</p>
                <Button
                  className="mt-3"
                  onClick={() => {
                    setSearch('');
                    set('categoria', '');
                  }}
                >
                  Limpar filtros
                </Button>
              </>
            ) : status === 'inactive' ? (
              'Nenhum produto inativo.'
            ) : (
              'Nenhum produto.'
            )
          }
          {...(status === 'active' && !filtered
            ? {
                firstUse: (
                  <EmptyState
                    title="Nenhum produto ainda"
                    action={
                      creating ? (
                        <Button variant="primary" onClick={() => setAdding(true)}>
                          Cadastrar o primeiro produto
                        </Button>
                      ) : null
                    }
                  >
                    Só o nome é obrigatório. Foto, preço sugerido e custo deixam o pedido mais
                    rápido de montar.
                  </EmptyState>
                ),
              }
            : {})}
        >
          {(items) => (
            <RecordList
              label={messages.nav.products}
              rows={items}
              onOpen={open}
              columns={[
                {
                  header: 'Produto',
                  cell: (product) => (
                    <span className="flex items-center gap-3">
                      <ProductPhoto
                        product={{
                          productId: product.id,
                          name: product.name,
                          photoVersion: product.photoVersion,
                        }}
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-semibold">
                          {product.name}
                        </span>
                        <span className="block truncate text-xs font-normal text-text-muted">
                          {product.sku}
                        </span>
                      </span>
                    </span>
                  ),
                },
                ...(items.some((product) => product.category)
                  ? [
                      {
                        header: 'Categoria',
                        cell: (product: ProductDto) => product.category?.name,
                      },
                    ]
                  : []),
                ...(can('cost.read') && items.some((product) => product.estimatedCost)
                  ? [{ header: 'Custo estimado', cell: cost, numeric: true }]
                  : []),
                { header: 'Preço sugerido', cell: price, numeric: true },
              ]}
              summary={(product) => ({
                visual: (
                  <ProductPhoto
                    product={{
                      productId: product.id,
                      name: product.name,
                      photoVersion: product.photoVersion,
                    }}
                    size="sm"
                  />
                ),
                title: product.name,
                value: price(product),
                meta: [product.sku, product.category?.name, can('cost.read') ? cost(product) : null]
                  .filter(Boolean)
                  .join(' · '),
              })}
            />
          )}
        </PagedList>
      </div>
      {adding ? (
        <ProductForm
          product={null}
          baseCurrency={baseCurrency}
          onClose={() => setAdding(false)}
          onOpen={open}
        />
      ) : null}
      {categoriesOpen ? <CategoriesSheet onClose={() => setCategoriesOpen(false)} /> : null}
    </>
  );
}
