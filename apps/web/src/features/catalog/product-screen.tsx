'use client';

import type { ProductActivityDto, ProductDto } from '@ordely/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader, Panel } from '@/components/page-header';
import { Actions } from '@/components/ui/actions';
import { Facts, type KeyFigure, KeyFigures } from '@/components/ui/key-figures';
import { Pagination, useClientPages } from '@/components/ui/pagination';
import { PageSkeleton } from '@/components/ui/loading';
import { FulfillmentIndicator } from '@/components/ui/status-indicator';
import { useToast } from '@/components/ui/toast';
import { amountIn, asCurrency } from '@/features/orders/labels';
import { ProductPurchaseSheet } from '@/features/purchasing/purchase-sheet';
import { resultsApi, RATES_KEY } from '@/features/results/api';
import { useSession } from '@/features/session/session-gate';
import { QueryState } from '@/features/settings/section';
import { formatShortDate } from '@/lib/format';
import { catalogApi } from './api';
import { PhotoField } from './photo-field';
import { ProductForm } from './product-form';
import { RecordAddress, useCanonicalAddress } from '@/features/records/record-address';
import { recordPath } from '@/features/records/record-paths';

const PAGE = 10;
const day = (date: string) => formatShortDate(new Date(`${date}T12:00:00Z`));
const rate = (value: string) => value.replace('.', ',');

type Sheet = 'edit' | 'duplicate' | 'buy' | null;

/** A ficha do produto: quanto rende, o que há em mãos, quem comprou e quanto custou. */
export function ProductScreen({ id }: { id: string }) {
  const product = useQuery({
    queryKey: ['products', 'one', id],
    queryFn: () => catalogApi.product(id),
  });
  useCanonicalAddress(product.data ? recordPath('product', product.data.number) : null);
  if (product.data) return <ProductView product={product.data} />;
  return product.error ? (
    <QueryState error={product.error} onRetry={() => product.refetch()} />
  ) : (
    <PageSkeleton />
  );
}

function ProductView({ product }: { product: ProductDto }) {
  const { organization, can } = useSession();
  const base = asCurrency(organization.baseCurrency);
  const amount = amountIn(base);
  const router = useRouter();
  const queryClient = useQueryClient();
  const notify = useToast();
  const [sheet, setSheet] = useState<Sheet>(null);
  const close = () => setSheet(null);
  const buying = can('purchasing');
  // Começa por "purchasing" para ser relido quando compras e pedidos mudam.
  const activity = useQuery({
    queryKey: ['purchasing', 'product-activity', product.id],
    queryFn: () => catalogApi.activity(product.id),
    staleTime: 0,
  });
  const rates = useQuery({
    queryKey: RATES_KEY,
    queryFn: resultsApi.rates,
    enabled: buying,
  });
  const toggle = useMutation({
    mutationFn: () => catalogApi.updateProduct(product.id, { active: !product.active }),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      notify(saved.active ? 'Produto reativado.' : 'Produto inativado.');
    },
    onError: (error) => notify(error.message, 'error'),
  });
  const data = activity.data;

  return (
    <>
      <PageHeader
        title={product.name}
        back={{ href: '/produtos', label: 'Produtos' }}
        description={[
          product.sku,
          product.category?.name,
          product.brand,
          product.active ? null : 'Inativo',
        ]
          .filter(Boolean)
          .join(' · ')}
        fullActions
        actions={
          <Actions
            actions={[
              can('sales.write') &&
                product.active && {
                  label: 'Novo pedido com ele',
                  primary: true,
                  href: `/pedidos/novo?produto=${product.id}`,
                },
              buying && {
                label: 'Compra avulsa',
                disabled: !rates.data,
                onSelect: () => setSheet('buy'),
              },
              {
                label: can('products.manage') ? 'Editar' : 'Ver cadastro',
                onSelect: () => setSheet('edit'),
              },
              can('products.create') && {
                label: 'Duplicar',
                onSelect: () => setSheet('duplicate'),
              },
              can('products.manage') && {
                label: product.active ? 'Inativar' : 'Reativar',
                disabled: toggle.isPending,
                onSelect: () => toggle.mutate(),
              },
            ]}
          />
        }
      >
        <KeyFigures figures={figuresOf(product, data, amount, can('profit.read'))} />
      </PageHeader>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-4">
          {data ? (
            <Orders orders={data.orders} amount={amount} />
          ) : (
            <QueryState error={activity.error} onRetry={() => activity.refetch()} />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {data?.purchases ? <Purchases purchases={data.purchases} amount={amount} /> : null}
          <Panel title="Foto">
            <PhotoField product={product} editable={can('products.manage')} />
          </Panel>
          <Panel title="Cadastro">
            <Facts
              facts={[
                [
                  'Preço sugerido',
                  product.suggestedPriceMinor ? amount(product.suggestedPriceMinor) : '–',
                ],
                ...(can('cost.read')
                  ? [
                      [
                        'Custo estimado',
                        product.estimatedCost
                          ? amountIn(product.estimatedCost.currency)(
                              product.estimatedCost.amountMinor,
                            )
                          : '–',
                      ] as [string, string],
                    ]
                  : []),
                ['Categoria', product.category?.name ?? '–'],
                ['Marca', product.brand ?? '–'],
                ['Descrição', product.description ?? '–'],
              ]}
            />
          </Panel>
        </div>
      </div>

      {sheet === 'edit' || sheet === 'duplicate' ? (
        <ProductForm
          key={sheet}
          product={sheet === 'edit' ? product : null}
          {...(sheet === 'duplicate' ? { template: product } : {})}
          baseCurrency={base}
          onClose={close}
          onOpen={(other) => {
            close();
            router.push(`/produtos/${other.number}`);
          }}
          onCreated={(created) => router.push(`/produtos/${created.number}`)}
        />
      ) : null}
      {sheet === 'buy' && rates.data ? (
        <ProductPurchaseSheet
          cycleId={null}
          base={base}
          rates={rates.data.suggested}
          initialProduct={product}
          onClose={close}
        />
      ) : null}
    </>
  );
}

/** Só entra o que o servidor mandou e o perfil pode ver. */
function figuresOf(
  product: ProductDto,
  data: ProductActivityDto | undefined,
  amount: (minor: string | bigint) => string,
  seesProfit: boolean,
): KeyFigure[] {
  const price = product.suggestedPriceMinor;
  const last = data?.purchases?.[0];
  const margin = price && last ? BigInt(price) - BigInt(last.unitCostBaseMinor) : null;
  const figures: KeyFigure[] = [];
  if (seesProfit) {
    figures.push({
      label: 'Margem pelo último custo',
      value: margin === null ? '–' : amount(margin),
      note:
        margin !== null && price && price !== '0'
          ? `${Math.round(Number((margin * 1000n) / BigInt(price)) / 10)}% do preço`
          : 'sem preço ou sem compra',
    });
  }
  figures.push({ label: 'Preço sugerido', value: price ? amount(price) : '–' });
  if (data?.purchases) {
    figures.push({
      label: 'Último custo',
      value: last ? amount(last.unitCostBaseMinor) : '–',
      note: last
        ? `${amountIn(last.unitCost.currency)(last.unitCost.amountMinor)} × ${rate(last.exchangeRate)} em ${day(last.purchasedOn)}`
        : 'nunca comprado',
    });
  }
  if (data?.stock) {
    const { surplus, toDeliver, pending } = data.stock;
    // Só as partes que existem: com as três, a nota não cabia e saía cortada.
    const parts = [
      surplus ? `${surplus} de sobra` : null,
      toDeliver ? `${toDeliver} para entregar` : null,
      pending ? `${pending} a comprar` : null,
    ].filter(Boolean);
    figures.push({
      label: 'Em mãos',
      value: surplus + toDeliver,
      note: parts.length > 0 ? parts.join(' · ') : 'nada parado nem pedido',
    });
  }
  figures.push({
    label: 'Vendidas',
    value: data?.sold.units ?? '–',
    note: data?.sold.salesMinor ? amount(data.sold.salesMinor) : null,
  });
  return figures;
}

const head = 'px-2 py-2 text-right font-medium';

function Orders({
  orders,
  amount,
}: {
  orders: ProductActivityDto['orders'];
  amount: (minor: string) => string;
}) {
  const rows = orders.map((order) => ({ ...order, id: order.orderId }));
  const { visible, pagination } = useClientPages(rows, PAGE);
  return (
    <Panel title="Pedidos com este produto">
      {orders.length === 0 ? (
        <p className="py-3 text-text-muted">Nenhum pedido confirmado com este produto.</p>
      ) : (
        <>
          <table className="rows w-full text-right text-[13px]">
            <caption className="sr-only">Pedidos com este produto</caption>
            <thead>
              <tr className="border-b border-border text-xs text-text-muted">
                <th scope="col" className="py-2 text-left font-medium">
                  Cliente
                </th>
                <th scope="col" className={head}>
                  Qtd.
                </th>
                <th scope="col" className={`hidden text-left! md:table-cell ${head}`}>
                  Situação
                </th>
                <th scope="col" className="py-2 pl-2 font-medium">
                  Preço
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((order) => (
                <tr key={order.orderId}>
                  <th scope="row" className="w-full max-w-0 py-2.5 text-left font-normal">
                    <Link
                      href={`/pedidos/${order.number}`}
                      className="block truncate text-accent-text"
                    >
                      {order.customerName} #{order.number}
                    </Link>
                    <span className="text-xs text-text-muted">{day(order.confirmedOn)}</span>
                  </th>
                  <td className="px-2 font-mono">{order.quantity}</td>
                  <td className="hidden whitespace-nowrap px-2 text-left md:table-cell">
                    <FulfillmentIndicator status={order.status} />
                  </td>
                  <td className="whitespace-nowrap pl-2 font-mono">
                    {amount(order.unitPriceMinor)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination label="pedidos do produto" {...pagination} />
        </>
      )}
    </Panel>
  );
}

function Purchases({
  purchases,
  amount,
}: {
  purchases: NonNullable<ProductActivityDto['purchases']>;
  amount: (minor: string) => string;
}) {
  const { can } = useSession();
  const { visible, pagination } = useClientPages(purchases, PAGE);
  return (
    <Panel title="Compras recentes">
      {purchases.length === 0 ? (
        <p className="py-3 text-text-muted">Nenhuma compra registrada.</p>
      ) : (
        <>
          <table className="rows w-full text-right text-[13px]">
            <caption className="sr-only">Compras recentes</caption>
            <thead>
              <tr className="border-b border-border text-xs text-text-muted">
                <th scope="col" className="py-2 text-left font-medium">
                  Compra
                </th>
                <th scope="col" className={head}>
                  Unid.
                </th>
                <th scope="col" className={head}>
                  Taxa
                </th>
                <th scope="col" className="py-2 pl-2 font-medium">
                  Custo un.
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((purchase) => (
                <tr key={purchase.id}>
                  <th scope="row" className="w-full max-w-0 py-2.5 text-left font-normal">
                    {day(purchase.purchasedOn)}
                    <span className="block truncate text-xs text-text-muted">
                      {purchase.cycleId && can('purchasing') ? (
                        <Link href={`/compras/${purchase.cycleId}`} className="text-accent-text">
                          {purchase.cycleName}
                        </Link>
                      ) : (
                        (purchase.cycleName ?? 'compra avulsa')
                      )}
                    </span>
                  </th>
                  <td className="px-2 font-mono">{purchase.quantity}</td>
                  <td className="px-2 font-mono">{rate(purchase.exchangeRate)}</td>
                  <td className="whitespace-nowrap pl-2 font-mono">
                    {amount(purchase.unitCostBaseMinor)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination label="compras do produto" {...pagination} />
        </>
      )}
    </Panel>
  );
}

/** A ficha pelo endereço: o número na loja ou o id dos links antigos. */
export function ProductPage({ param }: { param: string }) {
  return (
    <RecordAddress kind="product" param={param}>
      {(id) => <ProductScreen key={id} id={id} />}
    </RecordAddress>
  );
}
