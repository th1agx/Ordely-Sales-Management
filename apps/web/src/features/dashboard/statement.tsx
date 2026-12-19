import type { InsightsDto } from '@ordely/contracts';
import { Banknote, ReceiptText, Tag, TrendingUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { Figure } from '@/components/ui/figure';
import type { KeyFigure } from '@/components/ui/key-figures';
import { change } from './change';
import { Key, TrendChart } from './charts';
import { monthName, shortMonthName } from './months';

type Month = InsightsDto['trend'][number];

/** Vendas divididas pelos pedidos do mês; sem pedidos, não há ticket. */
const ticket = (month: Month) =>
  month.orders === 0 ? '0' : String(BigInt(month.salesMinor) / BigInt(month.orders));

function Change({ current, previous }: { current: string; previous: string }) {
  const percent = change(current, previous);
  if (percent === null) return <span className="text-text-muted">–</span>;
  return (
    <span>
      {percent > 0 ? '+' : ''}
      {percent}%
    </span>
  );
}

/** "↗ 12%" ou "↘ 8%" sobre o mês anterior; sem mês anterior, nada. */
const delta = (current: string, previous: string): string | null => {
  const percent = change(current, previous);
  if (percent === null) return null;
  return `${percent > 0 ? '↗' : percent < 0 ? '↘' : '='} ${Math.abs(percent)}%`;
};

/**
 * Os outros números do mês, cada um no seu espaço (DESIGN §9): recebido, lucro realizado, ticket
 * médio e pedidos, com a variação sobre o mês anterior. O vendido fica no painel do gráfico.
 */
export function monthFigures(trend: Month[], amount: (minor: string) => string): KeyFigure[] {
  const current = trend.at(-1)!;
  const previous = trend.at(-2)!;
  const before = shortMonthName(previous.month);
  const note = (value: (month: Month) => string, show = amount) => {
    const percent = delta(value(current), value(previous));
    return percent ? `${percent} que em ${before}` : `${before}: ${show(value(previous))}`;
  };
  const profit = (month: Month) => month.realizedProfitMinor ?? '0';
  const orders = (month: Month) => String(month.orders);
  return [
    {
      label: 'Recebido',
      value: amount(current.receivedMinor),
      icon: Banknote,
      note: note((month) => month.receivedMinor),
    },
    ...(current.realizedProfitMinor === null
      ? []
      : [
          {
            label: 'Lucro realizado',
            value: amount(profit(current)),
            icon: TrendingUp,
            note: note(profit),
          },
        ]),
    { label: 'Ticket médio', value: amount(ticket(current)), icon: Tag, note: note(ticket) },
    {
      label: 'Pedidos',
      value: orders(current),
      icon: ReceiptText,
      note: note(orders, (count) => count),
    },
  ];
}

/**
 * O painel principal: o vendido no mês em destaque e o gráfico dos seis meses. A tabela com todos
 * os números fica a um clique, para quem quer comparar linha a linha e para o leitor de tela.
 */
export function Statement({
  trend,
  amount,
  ready,
  action,
}: {
  trend: Month[];
  amount: (minor: string) => string;
  /** Pedidos prontos que ainda não contam no lucro. */
  ready: number;
  /** A escolha do mês. */
  action?: ReactNode;
}) {
  const current = trend.at(-1)!;
  const previous = trend.at(-2)!;
  const profit = current.realizedProfitMinor !== null;
  const growth = delta(current.salesMinor, previous.salesMinor);

  const rows = [
    { label: 'Vendas', value: (m: Month) => m.salesMinor },
    { label: 'Recebido', value: (m: Month) => m.receivedMinor },
    ...(profit
      ? [{ label: 'Lucro realizado', value: (m: Month) => m.realizedProfitMinor ?? '0' }]
      : []),
    { label: 'Pedidos', value: (m: Month) => String(m.orders), count: true },
    { label: 'Ticket médio', value: ticket },
  ];

  return (
    <section aria-label="Resultado dos últimos seis meses" className="flex h-full min-w-0 flex-col">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 className="text-[14px] font-medium">
            Vendido em {monthName(current.month).split(' ')[0]}
          </h2>
          <p className="font-display text-[34px] font-medium leading-11 md:text-[40px] md:leading-12">
            <Figure text={amount(current.salesMinor)} />
          </p>
          <p className="mt-0.5 text-[13px] text-text-muted">
            {growth
              ? `${growth} que em ${shortMonthName(previous.month)}`
              : `${shortMonthName(previous.month)}: ${amount(previous.salesMinor)}`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-3 max-sm:w-full max-sm:items-start">
          {action}
          <Key
            items={[
              { label: 'Vendido', color: 'var(--chart-1)', mark: 'bars' },
              { label: 'Recebido', color: 'var(--chart-2)', mark: 'line' },
              ...(profit
                ? [{ label: 'Lucro realizado', color: 'var(--chart-2)', mark: 'dots' as const }]
                : []),
            ]}
          />
        </div>
      </header>
      <TrendChart
        points={trend.map((month, i) => ({
          label: shortMonthName(month.month),
          sold: Number(month.salesMinor),
          received: Number(month.receivedMinor),
          profit: month.realizedProfitMinor === null ? null : Number(month.realizedProfitMinor),
          value: amount(month.salesMinor),
          when: monthName(month.month),
          delta: i > 0 ? delta(month.salesMinor, trend[i - 1]!.salesMinor) : null,
          tip: (
            <>
              <span className="flex justify-between">
                Recebido <span className="font-mono">{amount(month.receivedMinor)}</span>
              </span>
              {month.realizedProfitMinor === null ? null : (
                <span className="flex justify-between">
                  Lucro <span className="font-mono">{amount(month.realizedProfitMinor)}</span>
                </span>
              )}
              <span className="flex justify-between">
                Pedidos <span className="font-mono">{month.orders}</span>
              </span>
            </>
          ),
        }))}
      />

      <details className="group mt-3">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[13px] font-medium text-accent-text [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Ver os números dos seis meses</span>
          <span className="hidden group-open:inline">Esconder os números</span>
        </summary>
        <table className="mt-3 w-full text-right text-[13px]">
          <caption className="sr-only">Indicadores por mês, até {monthName(current.month)}</caption>
          <thead>
            <tr className="border-b border-border text-xs text-text-muted">
              <th scope="col" className="py-2 text-left font-medium">
                <span className="sr-only">Indicador</span>
              </th>
              {trend.map((month) => (
                <th
                  key={month.month}
                  scope="col"
                  className={`px-2 py-2 font-medium ${month === current ? 'text-text' : 'max-md:hidden'}`}
                >
                  {shortMonthName(month.month)}
                </th>
              ))}
              <th scope="col" className="py-2 pl-2 font-medium">
                {shortMonthName(current.month)} × {shortMonthName(previous.month)}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map(({ label, value, count }) => (
              <tr key={label}>
                <th scope="row" className="py-2 text-left font-medium">
                  {label}
                </th>
                {trend.map((month) => (
                  <td
                    key={month.month}
                    className={`whitespace-nowrap px-2 font-mono ${month === current ? 'font-semibold' : 'text-text-muted max-md:hidden'}`}
                  >
                    {count ? value(month) : amount(value(month))}
                  </td>
                ))}
                <td className="pl-2 font-mono">
                  <Change current={value(current)} previous={value(previous)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {current.realizedProfitMinor !== null && ready > 0 ? (
          <p className="pt-2 text-xs text-text-muted">
            O lucro conta só os pedidos já entregues. Há{' '}
            {ready === 1 ? '1 pronto' : `${ready} prontos`} para entrega.
          </p>
        ) : null}
      </details>
    </section>
  );
}
