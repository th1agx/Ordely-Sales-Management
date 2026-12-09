import type { InsightsDto } from '@ordely/contracts';
import type { KeyFigure } from '@/components/ui/key-figures';
import { change } from './change';
import { Key, Sparkline, TrendChart } from './charts';
import { monthName, shortMonthName } from './months';

type Month = InsightsDto['trend'][number];

/** Vendas divididas pelos pedidos do mês; sem pedidos, não há ticket. */
const ticket = (month: Month) =>
  month.orders === 0 ? '0' : String(BigInt(month.salesMinor) / BigInt(month.orders));

function Change({ current, previous }: { current: string; previous: string }) {
  const percent = change(current, previous);
  if (percent === null) return <span className="text-text-muted">–</span>;
  return (
    <span className={percent < 0 ? 'text-danger' : percent > 0 ? 'text-success' : ''}>
      {percent > 0 ? '+' : ''}
      {percent}%
    </span>
  );
}

const delta = (current: string, previous: string) => {
  const percent = change(current, previous);
  return percent === null ? null : (
    <span className={percent < 0 ? 'text-danger' : percent > 0 ? 'text-success' : ''}>
      {percent > 0 ? '+' : percent < 0 ? '−' : ''}
      {Math.abs(percent)}%
    </span>
  );
};

/**
 * Os números do mês (DESIGN §9): o vendido em destaque, com o ticket médio, depois recebido e
 * lucro realizado, cada um com a variação sobre o mês anterior e a linha dos seis meses.
 */
export function monthFigures(trend: Month[], amount: (minor: string) => string): KeyFigure[] {
  const current = trend.at(-1)!;
  const previous = trend.at(-2)!;
  const before = shortMonthName(previous.month);
  const line = (value: (month: Month) => string, color: string) => (
    <Sparkline values={trend.map((month) => Number(value(month)))} color={color} />
  );
  const against = (value: (month: Month) => string) => (
    <>
      {delta(value(current), value(previous))} sobre {before}
    </>
  );
  const profit = (month: Month) => month.realizedProfitMinor ?? '0';
  return [
    {
      label: `Vendido em ${monthName(current.month).split(' ')[0]}`,
      value: amount(current.salesMinor),
      note: (
        <>
          {delta(current.salesMinor, previous.salesMinor)} sobre {before} ·{' '}
          {current.orders === 1 ? '1 pedido' : `${current.orders} pedidos`} · ticket{' '}
          {amount(ticket(current))}
        </>
      ),
      chart: line((month) => month.salesMinor, 'var(--chart-sold)'),
    },
    {
      label: 'Recebido',
      value: amount(current.receivedMinor),
      note: against((month) => month.receivedMinor),
      chart: line((month) => month.receivedMinor, 'var(--chart-received)'),
    },
    ...(current.realizedProfitMinor === null
      ? []
      : [
          {
            label: 'Lucro realizado',
            value: amount(profit(current)),
            note: against(profit),
            chart: line(profit, 'var(--chart-profit)'),
          },
        ]),
  ];
}

/**
 * Os seis meses num gráfico: vendido em barras, recebido e lucro realizado em linhas, o mês
 * escolhido em violeta cheio. A tabela com todos os números fica a um clique, para quem quer
 * comparar linha a linha e para o leitor de tela.
 */
export function Statement({
  trend,
  amount,
  ready,
}: {
  trend: Month[];
  amount: (minor: string) => string;
  /** Pedidos prontos que ainda não contam no lucro. */
  ready: number;
}) {
  const current = trend.at(-1)!;
  const previous = trend.at(-2)!;
  const profit = current.realizedProfitMinor !== null;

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
    <section aria-label="Resultado dos últimos seis meses" className="min-w-0">
      <header className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 className="text-[14px] font-semibold">
          {profit ? 'Vendido, recebido e lucro' : 'Vendido e recebido'}
        </h2>
        <Key
          items={[
            { label: 'Vendido', color: 'var(--chart-sold)' },
            { label: 'Recebido', color: 'var(--chart-received)', line: true },
            ...(profit
              ? [{ label: 'Lucro realizado', color: 'var(--chart-profit)', line: true }]
              : []),
          ]}
        />
      </header>
      <TrendChart
        points={trend.map((month) => ({
          label: shortMonthName(month.month),
          sold: Number(month.salesMinor),
          received: Number(month.receivedMinor),
          profit: month.realizedProfitMinor === null ? null : Number(month.realizedProfitMinor),
          tip: (
            <>
              <span className="block pb-1 font-semibold">{monthName(month.month)}</span>
              <span className="flex justify-between">
                Vendido <span className="font-mono">{amount(month.salesMinor)}</span>
              </span>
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
