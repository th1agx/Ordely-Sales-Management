'use client';

import type { CurrencyCode } from '@ordely/domain';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Panel } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { amountIn } from '@/features/orders/labels';
import { QueryState } from '@/features/settings/section';
import { cycleResultKey, resultsApi } from './api';
import { ExchangeBlock } from './exchange-block';
import { ExchangeSheet } from './exchange-sheet';
import { ExpenseList } from './expense-list';
import { ExpenseSheet } from './expense-sheet';

/** Gasto, receita, despesas e margem de uma lista (PRODUCT §6.10). */
export function CycleResultSection({
  cycleId,
  base,
  open,
}: {
  cycleId: string;
  base: CurrencyCode;
  open: boolean;
}) {
  const result = useQuery({
    queryKey: cycleResultKey(cycleId),
    queryFn: () => resultsApi.cycle(cycleId),
  });
  const [adding, setAdding] = useState(false);
  const [exchanging, setExchanging] = useState(false);
  const amount = amountIn(base);
  const data = result.data;

  return (
    <>
      <Panel title="Resultado da lista" className="mt-4">
        {data ? (
          <div className="grid gap-x-8 lg:grid-cols-2">
            <div className="py-1">
              <dl className="space-y-1 text-[13px]">
                {(
                  [
                    ['Gasto nas compras', data.spentMinor],
                    ['Sobras e baixas', data.unallocatedCostMinor],
                    ['Receita dos pedidos', data.revenueMinor],
                    ['Custo do que foi para pedidos', data.allocatedCostMinor],
                    ['Despesas', data.expensesMinor],
                  ] as const
                ).map(([label, value]) =>
                  value === null ? null : (
                    <div key={label} className="flex justify-between gap-3">
                      <dt className="text-text-muted">{label}</dt>
                      <dd className="font-mono text-xs">{amount(value)}</dd>
                    </div>
                  ),
                )}
                {data.marginMinor === null ? null : (
                  <div className="flex justify-between gap-3 border-t border-border pt-1 font-semibold">
                    <dt>Margem</dt>
                    <dd className="font-mono text-xs">{amount(data.marginMinor)}</dd>
                  </div>
                )}
              </dl>
              {data.marginMinor === null ? null : (
                <p className="mt-1 text-xs text-text-muted">
                  Receita menos custo e despesas. Sobras ficam fora até irem para um pedido.
                </p>
              )}
            </div>
            <div className="border-t border-border pt-2 lg:border-0 lg:pt-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">Despesas</h3>
                {open ? (
                  <Button size="sm" onClick={() => setAdding(true)}>
                    Registrar despesa
                  </Button>
                ) : null}
              </div>
              {data.expenses.length > 0 ? (
                <ExpenseList expenses={data.expenses} base={base} editable={open} />
              ) : (
                <p className="py-2 text-[13px] text-text-muted">
                  Frete, taxas, passagem e hospedagem desta lista.
                </p>
              )}
            </div>
            {base === 'USD' || (!open && data.exchanges.length === 0) ? null : (
              <ExchangeBlock
                result={data}
                base={base}
                open={open}
                onAdd={() => setExchanging(true)}
              />
            )}
          </div>
        ) : (
          <QueryState error={result.error} onRetry={() => result.refetch()} />
        )}
      </Panel>
      {adding && data ? (
        <ExpenseSheet
          cycleId={cycleId}
          base={base}
          rates={data.suggestedRates}
          listRate={data.listRate}
          onClose={() => setAdding(false)}
        />
      ) : null}
      {exchanging ? (
        <ExchangeSheet cycleId={cycleId} base={base} onClose={() => setExchanging(false)} />
      ) : null}
    </>
  );
}
