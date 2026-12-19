import type { DashboardDto, InsightsDto } from '@ordely/contracts';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { buttonClass } from '@/components/ui/button';
import { Figure } from '@/components/ui/figure';
import { formatShortDate } from '@/lib/format';
import { ShareBar } from './charts';

/** A força do véu de cada cartão da pilha, do fundo para a frente: cada vez mais claro. */
const VEILS = [0.08, 0.12, 0.16, 0.21, 0.27];

const AGES = {
  week: { label: 'Até 7 dias', color: 'var(--chart-2)' },
  month: { label: '8 a 30 dias', color: 'var(--chart-1)' },
  older: { label: 'Mais de 30 dias', color: 'var(--chart-4)' },
} as const;

type Aging = InsightsDto['aging'];

const share = (aging: Aging, minor: string) => {
  const total = aging.reduce((sum, age) => sum + Number(age.balanceMinor), 0);
  return total === 0 ? 0 : Math.round((Number(minor) / total) * 100);
};

const parts = (aging: Aging) =>
  aging.map((age) => ({ value: Number(age.balanceMinor), color: AGES[age.range].color }));

/**
 * O segundo painel de destaque: quanto falta receber, as ações, há quanto tempo está em aberto e
 * quem mais deve, numa pilha de cartões do maior saldo para o menor.
 */
export function Receivable({
  data,
  aging,
  amount,
}: {
  data: DashboardDto;
  aging: Aging | undefined;
  amount: (minor: string) => string;
}) {
  if (data.receivableMinor === null) return null;
  return (
    <section aria-label="A receber" className="glass pane hero flex min-w-0 flex-col">
      <h2 className="text-[14px] font-medium">A receber</h2>
      <p className="font-display text-[34px] font-medium leading-11 md:text-[40px] md:leading-12">
        <Figure text={amount(data.receivableMinor)} />
      </p>
      <p className="mt-0.5 text-[13px] text-text-muted">
        {data.ordersWithBalance === 1
          ? '1 pedido com saldo'
          : `${data.ordersWithBalance} pedidos com saldo`}
      </p>
      <div className="mt-4 flex gap-2 *:flex-1">
        <Link href="/pedidos?filtro=saldo" className={buttonClass('primary')}>
          Receber
        </Link>
        <Link href="/financeiro" className={buttonClass('secondary')}>
          Ver financeiro
        </Link>
      </div>
      {aging ? (
        <div className="mt-4">
          <ShareBar parts={parts(aging)} />
          <ul aria-label="A receber por idade" className="mt-2.5 flex flex-col gap-1.5">
            {aging.map((age) => (
              <li key={age.range} className="flex items-center gap-2 text-[12.5px]">
                <span
                  aria-hidden
                  className="size-2.5 shrink-0 rounded-[2px]"
                  style={{ background: AGES[age.range].color }}
                />
                <span className="min-w-0 flex-1 truncate">
                  {AGES[age.range].label}
                  <span className="text-text-muted">
                    {' '}
                    · {age.orders === 1 ? '1 pedido' : `${age.orders} pedidos`}
                  </span>
                </span>
                <span className="whitespace-nowrap font-mono font-semibold">
                  {amount(age.balanceMinor)}
                </span>
                <span className="w-9 text-right font-mono text-text-muted">
                  {share(aging, age.balanceMinor)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <Debtors data={data} amount={amount} />
    </section>
  );
}

/** Do fundo da pilha para a frente: cada cartão cobre o pé do anterior, e todos ficam legíveis. */
function Debtors({ data, amount }: { data: DashboardDto; amount: (minor: string) => string }) {
  return (
    <div className="mt-auto pt-4">
      <h3 className="pb-2 text-[13px] font-medium">Quem mais deve</h3>
      {data.debtors.length === 0 ? (
        <p className="pb-2 text-text-muted">Ninguém está devendo.</p>
      ) : (
        <ul className="wallet -mb-3.5 md:-mb-4">
          {data.debtors.map((debtor, i) => (
            <li
              key={debtor.customerId}
              className={i > 0 ? '-mt-3' : ''}
              style={{ paddingInline: (data.debtors.length - 1 - i) * 4 }}
            >
              <Link
                href={`/pedidos?cliente=${debtor.customerId}&filtro=saldo`}
                className="wallet-card flex min-h-13 items-center justify-between gap-3 rounded-t-xl px-4 pt-1.5 pb-4"
                style={
                  {
                    '--veil': VEILS[VEILS.length - data.debtors.length + i] ?? VEILS[0],
                  } as CSSProperties
                }
              >
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold">
                    {debtor.customerName}
                  </span>
                  <span className="block text-[11.5px]">
                    desde {formatShortDate(new Date(`${debtor.since}T12:00:00Z`))}
                  </span>
                </span>
                <span className="whitespace-nowrap text-[14px] font-semibold">
                  {amount(debtor.balanceMinor)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
