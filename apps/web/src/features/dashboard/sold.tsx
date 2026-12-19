import type { InsightsDto } from '@ordely/contracts';
import Link from 'next/link';
import { Panel } from '@/components/page-header';
import { Initials } from '@/components/ui/initials';
import { compact, Donut, Meter, REST, SERIES } from './charts';

type Amount = (minor: string) => string;

const soldIn = (insights: InsightsDto) => Number(insights.trend.at(-1)!.salesMinor);
const percent = (minor: string, total: number) =>
  total === 0 ? 0 : Math.round((Number(minor) / total) * 100);

/** De onde vêm as vendas do mês: a rosca por categoria e a lista com valor e parte. */
export function Categories({ insights, amount }: { insights: InsightsDto; amount: Amount }) {
  const total = soldIn(insights);
  const rows = insights.categories.map((category, i) => ({
    id: `${category.others}-${category.name}`,
    label: category.others ? 'Outras' : (category.name ?? 'Sem categoria'),
    salesMinor: category.salesMinor,
    color: category.others ? REST : (SERIES[i % SERIES.length] ?? REST),
  }));
  return (
    <Panel title="Vendas por categoria" fill>
      {rows.length === 0 ? (
        <p className="py-3 text-text-muted">Nada vendido neste mês.</p>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-around gap-4">
          <Donut
            parts={rows.map((row) => ({ value: Number(row.salesMinor), color: row.color }))}
            center={compact(total)}
            caption={rows.length === 1 ? '1 categoria' : `${rows.length} categorias`}
          />
          <ul aria-label="Vendas por categoria" className="flex w-full min-w-0 flex-col gap-2">
            {rows.map((row) => (
              <li key={row.id} className="flex items-center gap-2.5 text-[13px]">
                <span
                  aria-hidden
                  className="size-2.5 shrink-0 rounded-[2px]"
                  style={{ background: row.color }}
                />
                <span className="min-w-0 flex-1 truncate">{row.label}</span>
                <span className="whitespace-nowrap font-mono font-semibold">
                  {amount(row.salesMinor)}
                </span>
                <span className="w-9 text-right font-mono text-text-muted">
                  {percent(row.salesMinor, total)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

interface Ranked {
  id: string;
  label: string;
  detail: string;
  salesMinor: string;
  href?: string;
}

function RankedList({ title, rows, amount }: { title: string; rows: Ranked[]; amount: Amount }) {
  const max = Math.max(0, ...rows.map((row) => Number(row.salesMinor)));
  return (
    <Panel title={title} fill>
      {rows.length === 0 ? (
        <p className="py-3 text-text-muted">Nada vendido neste mês.</p>
      ) : (
        <ol className="row-list flex-1 *:flex *:max-h-24 *:flex-1 *:flex-col *:justify-center">
          {rows.map((row) => {
            const line = (
              <>
                <Initials name={row.label} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate font-semibold">{row.label}</span>
                    <span className="whitespace-nowrap font-semibold">
                      {amount(row.salesMinor)}
                    </span>
                  </span>
                  <span className="block text-xs text-text-muted">{row.detail}</span>
                  <Meter value={Number(row.salesMinor)} max={max} color="var(--chart-1)" />
                </span>
              </>
            );
            const layout = 'flex min-h-16 items-center gap-3 py-2';
            return (
              <li key={row.id}>
                {row.href ? (
                  <Link href={row.href} className={`${layout} hover:text-accent-text`}>
                    {line}
                  </Link>
                ) : (
                  <span className={layout}>{line}</span>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

/** Os cinco produtos com maior valor vendido no mês, com as unidades (PRODUCT §8). */
export function TopProducts({ insights, amount }: { insights: InsightsDto; amount: Amount }) {
  return (
    <RankedList
      title="Produtos mais vendidos"
      amount={amount}
      rows={insights.topProducts.map((product) => ({
        id: product.productId,
        label: product.name,
        detail: product.units === 1 ? '1 un.' : `${product.units} un.`,
        salesMinor: product.salesMinor,
      }))}
    />
  );
}

/** Os cinco clientes que mais compraram no mês, com os pedidos (PRODUCT §8). */
export function TopCustomers({ insights, amount }: { insights: InsightsDto; amount: Amount }) {
  return (
    <RankedList
      title="Melhores clientes"
      amount={amount}
      rows={insights.topCustomers.map((customer) => ({
        id: customer.customerId,
        label: customer.name,
        detail: customer.orders === 1 ? '1 pedido' : `${customer.orders} pedidos`,
        salesMinor: customer.salesMinor,
        href: `/pedidos?cliente=${customer.customerId}`,
      }))}
    />
  );
}
