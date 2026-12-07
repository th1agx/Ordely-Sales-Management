import type { OrderDto, OrderItemDto, OrderResultDto } from '@ordely/contracts';
import Link from 'next/link';
import { Panel } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { ProductPhoto } from '@/components/ui/product-photo';
import { Units } from '@/components/ui/units';
import { bestFigure } from '@/features/results/profit';
import { waitingDelivery } from './delivery';
import { amountIn } from './labels';
import { Usd } from './usd';

type Source = OrderResultDto['items'][number]['sources'][number];

/** "US$ 799,00 × 5,42", só quando a compra foi em outra moeda. */
function sourceText(sources: Source[], base: string): string {
  return sources
    .filter((source) => source.unitCost.currency !== base)
    .map(
      (source) =>
        `${amountIn(source.unitCost.currency)(source.unitCost.amountMinor)} × ${source.exchangeRate.replace('.', ',')}`,
    )
    .join(' + ');
}

const head = 'px-2 py-2 text-right font-medium';

/** Os itens do pedido: o que foi comprado e entregue de cada um, de que lista e por quanto. */
export function OrderItems({
  order,
  costs,
  linkLists,
  handlingStock,
  onRelease,
}: {
  order: OrderDto;
  /** O custo por item, para quem pode vê-lo. */
  costs: OrderResultDto | undefined;
  linkLists: boolean;
  handlingStock: boolean;
  onRelease: (item: OrderItemDto) => void;
}) {
  const amount = amountIn(order.currency);
  const confirmed = order.lifecycle === 'confirmed';
  const showCost = costs?.applies === true;

  return (
    <Panel title="Itens">
      <table className="w-full text-right text-[13px]">
        <caption className="sr-only">Itens do pedido</caption>
        <thead>
          <tr className="border-b border-border text-xs text-text-muted">
            <th scope="col" className="py-2 text-left font-medium">
              Produto
            </th>
            {confirmed ? (
              <>
                <th scope="col" className={head}>
                  Comprado
                </th>
                <th scope="col" className={`hidden md:table-cell ${head}`}>
                  Entregues
                </th>
              </>
            ) : null}
            <th scope="col" className={`hidden xl:table-cell ${head}`}>
              Preço
            </th>
            {showCost ? (
              <th scope="col" className={`hidden lg:table-cell ${head}`}>
                Custo
              </th>
            ) : null}
            <th scope="col" className="py-2 pl-2 text-right font-medium">
              Subtotal
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {order.items.map((item) => {
            const cost = costs?.items.find((found) => found.itemId === item.id);
            const figure = cost
              ? bestFigure(cost.realizedCostMinor, cost.estimatedCostMinor)
              : undefined;
            const bought = cost ? sourceText(cost.sources, order.currency) : '';
            return (
              <tr key={item.id}>
                <th scope="row" className="w-full max-w-0 py-3 text-left font-normal">
                  <span className="flex items-start gap-3">
                    <ProductPhoto
                      product={{
                        productId: item.productId,
                        name: item.productName,
                        photoVersion: item.photoVersion,
                      }}
                      size="lg"
                      className="max-md:hidden"
                    />
                    <span className="min-w-0 flex-1">
                      <Link
                        href={`/produtos/${item.productId}`}
                        className="line-clamp-2 text-[14px] font-semibold leading-5 hover:text-accent-text"
                      >
                        {item.productName}
                      </Link>
                      <span className="block font-mono text-xs text-text-muted">
                        {item.quantity} × {amount(item.unitPriceMinor)} · {item.sku}
                      </span>
                      <Usd
                        minor={item.unitPriceMinor}
                        currency={order.currency}
                        className="block font-mono text-xs text-text-muted xl:hidden"
                      />
                      {item.cycle ? (
                        <span className="block truncate text-xs text-text-muted">
                          {linkLists ? (
                            <Link href={`/compras/${item.cycle.id}`} className="text-accent-text">
                              {item.cycle.name}
                            </Link>
                          ) : (
                            item.cycle.name
                          )}
                        </span>
                      ) : null}
                      {item.deliveredQuantity > 0 ? (
                        <span className="block text-xs text-text-muted">
                          {item.deliveredQuantity} de {item.quantity}{' '}
                          {item.deliveredQuantity === 1 ? 'entregue' : 'entregues'}
                        </span>
                      ) : null}
                      {waitingDelivery(item) > 0 && handlingStock ? (
                        <Button
                          size="sm"
                          className="mt-2"
                          aria-label={`Liberar unidades de ${item.productName}`}
                          onClick={() => onRelease(item)}
                        >
                          Liberar unidades
                        </Button>
                      ) : null}
                    </span>
                  </span>
                </th>
                {confirmed ? (
                  <>
                    <td className="px-2">
                      <span className="flex justify-end">
                        <Units
                          label="Unidades compradas"
                          filled={item.allocatedQuantity}
                          total={item.quantity}
                        />
                      </span>
                    </td>
                    <td className="hidden px-2 font-mono md:table-cell">
                      {item.deliveredQuantity}/{item.quantity}
                    </td>
                  </>
                ) : null}
                <td className="hidden whitespace-nowrap px-2 font-mono xl:table-cell">
                  {amount(item.unitPriceMinor)}
                  <Usd minor={item.unitPriceMinor} currency={order.currency} />
                </td>
                {showCost ? (
                  <td className="hidden whitespace-nowrap px-2 font-mono lg:table-cell">
                    {!figure || figure.minor === null ? (
                      <span className="text-text-muted">incompleto</span>
                    ) : (
                      <>
                        {figure.kind === 'estimado' ? '≈ ' : ''}
                        {amount(figure.minor)}
                        <Usd minor={figure.minor} currency={order.currency} />
                      </>
                    )}
                    {bought ? (
                      <span className="block text-xs text-text-muted">{bought}</span>
                    ) : null}
                  </td>
                ) : null}
                <td className="whitespace-nowrap pl-2 font-mono">
                  {amount(item.subtotalMinor)}
                  <Usd minor={item.subtotalMinor} currency={order.currency} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Panel>
  );
}
