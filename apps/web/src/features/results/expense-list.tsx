'use client';

import type { ExpenseDto } from '@ordely/contracts';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { useToast } from '@/components/ui/toast';
import { amountIn } from '@/features/orders/labels';
import { useRefreshPurchasing } from '@/features/purchasing/refresh';
import { formatShortDate } from '@/lib/format';
import { resultsApi } from './api';

export function ExpenseList({
  expenses,
  base,
  editable,
}: {
  expenses: ExpenseDto[];
  base: string;
  editable: boolean;
}) {
  const notify = useToast();
  const ask = useConfirm();
  const refresh = useRefreshPurchasing();
  const remove = useMutation({
    mutationFn: resultsApi.removeExpense,
    onSuccess: async () => {
      await refresh();
      notify('Despesa excluída.');
    },
    onError: (error) => notify(error.message, 'error'),
  });
  return (
    <ul className="row-list">
      {expenses.map((expense) => (
        <li key={expense.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
          <span className="min-w-0">
            <span className="block truncate font-semibold">{expense.description}</span>
            <span className="text-xs text-text-muted">
              {formatShortDate(new Date(`${expense.incurredOn}T12:00:00Z`))}
              {expense.amount.currency === base
                ? ''
                : ` · ${amountIn(expense.amount.currency)(expense.amount.amountMinor)} a ${expense.exchangeRate.replace('.', ',')}`}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span className="font-mono text-xs">{amountIn(base)(expense.baseMinor)}</span>
            {editable ? (
              <Button
                size="sm"
                variant="danger"
                aria-label={`Excluir ${expense.description}`}
                disabled={remove.isPending}
                onClick={async () => {
                  const sure = await ask({
                    title: `Excluir a despesa “${expense.description}”?`,
                    confirm: 'Excluir despesa',
                  });
                  if (sure) remove.mutate(expense.id);
                }}
              >
                Excluir
              </Button>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  );
}
