'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { EmptyState, Summary } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { ListSkeleton } from '@/components/ui/record-list';
import { amountIn, asCurrency } from '@/features/orders/labels';
import { monthName, recentMonths } from '@/features/dashboard/months';
import { useSession } from '@/features/session/session-gate';
import { QueryState } from '@/features/settings/section';
import { expensesKey, resultsApi } from './api';
import { ExpenseList } from './expense-list';
import { ExpenseSheet } from './expense-sheet';

const thisMonth = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' })
    .format(new Date())
    .slice(0, 7);

/** Despesas que não pertencem a uma lista. */
export function ExpensesScreen() {
  const { organization } = useSession();
  const base = asCurrency(organization.baseCurrency);
  const [month, setMonth] = useState(thisMonth);
  const [adding, setAdding] = useState(false);
  const expenses = useQuery({
    queryKey: expensesKey(month),
    queryFn: () => resultsApi.expenses(month),
  });

  return (
    <>
      <Summary
        title="Despesas gerais"
        back={{ href: '/compras', label: 'Compras' }}
        aside={
          <Button variant="primary" onClick={() => setAdding(true)}>
            Nova despesa
          </Button>
        }
        figure={expenses.data ? amountIn(base)(expenses.data.totalMinor) : '–'}
        caption={month ? 'no mês' : 'no total'}
      />
      <Select
        label="Mês"
        className="mb-4 rounded-full! md:w-52!"
        value={month}
        options={[
          ...recentMonths(24).map((value) => ({ value, label: monthName(value) })),
          { value: '', label: 'Todo o período' },
        ]}
        onChange={setMonth}
      />
      {!expenses.data ? (
        expenses.error ? (
          <QueryState error={expenses.error} onRetry={() => expenses.refetch()} />
        ) : (
          <ListSkeleton />
        )
      ) : expenses.data.items.length === 0 ? (
        <EmptyState title="Nenhuma despesa geral neste período">
          Despesas de uma viagem são registradas na própria lista de compras.
        </EmptyState>
      ) : (
        <div className="glass pane">
          <ExpenseList expenses={expenses.data.items} base={base} editable />
        </div>
      )}
      {adding ? (
        <ExpenseSheet
          cycleId={null}
          base={base}
          rates={expenses.data?.suggestedRates ?? {}}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </>
  );
}
