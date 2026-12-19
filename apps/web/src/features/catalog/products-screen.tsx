'use client';

import type { ProductDto } from '@ordely/contracts';
import { type CurrencyCode, isCurrencyCode, money } from '@ordely/domain';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { TabPanel } from '@/components/ui/tab-panel';
import { ProductPhoto } from '@/components/ui/product-photo';
import { SearchField } from '@/components/ui/field';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { Select } from '@/components/ui/select';
import { PagedList, usePagedList } from '@/features/list/paged-list';
import { useFilters, useSearchShortcut } from '@/features/list/use-filters';
import { useSession } from '@/features/session/session-gate';
import { formatMoney } from '@/lib/format';
import { messages } from '@/messages/pt-BR';
import { CATEGORIES_KEY, catalogApi } from './api';
import { productCounts } from './queries';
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
  const counts = useQuery(productCounts(term, categoryId));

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
      />
      <div className="min-w-0">
        <div className="mb-4 flex flex-col gap-2 lg:flex-row-reverse lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
            <SearchField
              ref={searchRef}
              label="Buscar por nome ou SKU"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {hasCategories ? (
              <Select
                label="Categoria"
                className="rounded-full! sm:w-52!"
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
                className="rounded-full! sm:w-44!"
                value={sort}
                options={SORTS.map(({ value, label }) => ({ value, label }))}
                onChange={(value) =>
                  set('ordem', SORTS.find((option) => option.value === value)!.slug)
                }
              />
            )}
          </div>
          <div className="min-w-0">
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
        <TabPanel index={status === 'inactive' ? 1 : 0} pending={list.isPlaceholderData}>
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
              <ul
                aria-label={messages.nav.products}
                className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 xl:grid-cols-4"
              >
                {items.map((product) => (
                  <li key={product.id} className="glass lift min-w-0">
                    <button
                      type="button"
                      onClick={() => open(product)}
                      className="flex h-full w-full flex-col rounded-lg p-3 text-left md:p-4"
                    >
                      <ProductPhoto
                        product={{
                          productId: product.id,
                          name: product.name,
                          photoVersion: product.photoVersion,
                        }}
                        size="cover"
                      />
                      <span className="mt-3 block w-full truncate text-[15px] font-semibold">
                        {product.name}
                      </span>
                      <span className="block w-full truncate text-xs text-text-muted">
                        {[product.sku, product.category?.name].filter(Boolean).join(', ')}
                      </span>
                      <span className="mt-auto flex w-full flex-wrap items-baseline justify-between gap-x-3 pt-3">
                        <span className="font-display text-[18px] font-semibold tabular-nums">
                          {price(product) || (
                            <span className="text-[13px] font-normal text-text-muted">
                              Sem preço
                            </span>
                          )}
                        </span>
                        {can('cost.read') && product.estimatedCost ? (
                          <span className="text-xs text-text-muted">custo {cost(product)}</span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </PagedList>
        </TabPanel>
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
