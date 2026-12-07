'use client';

import type { CycleResultDto } from '@ordely/contracts';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { useToast } from '@/components/ui/toast';
import { amountIn } from '@/features/orders/labels';
import { useRefreshPurchasing } from '@/features/purchasing/refresh';
import { formatShortDate } from '@/lib/format';
import { resultsApi } from './api';

/** As trocas de câmbio da lista e o saldo em dólar (PRODUCT §6.9). */
export function ExchangeBlock({
  result,
  base,
  open,
  onAdd,
}: {
  result: CycleResultDto;
  base: string;
  open: boolean;
  onAdd: () => void;
}) {
  const notify = useToast();
  const ask = useConfirm();
  const refresh = useRefreshPurchasing();
  const remove = useMutation({
    mutationFn: resultsApi.removeExchange,
    onSuccess: async () => {
      await refresh();
      notify('Troca excluída.');
    },
    onError: (error) => notify(error.message, 'error'),
  });
  const usd = amountIn('USD');
  const exchanged = result.exchanges.reduce((sum, row) => sum + BigInt(row.usdMinor), 0n);
  const left = exchanged - BigInt(result.usdSpentMinor);

  return (
    <div className="mt-2 border-t border-border pt-2 lg:col-span-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">Câmbio</h3>
        {open ? (
          <Button size="sm" onClick={onAdd}>
            Registrar troca
          </Button>
        ) : null}
      </div>
      {result.listRate ? (
        <>
          <ul className="divide-y divide-border">
            {result.exchanges.map((exchange) => {
              const label = `${amountIn(base)(exchange.paidMinor)} por ${usd(exchange.usdMinor)}`;
              return (
                <li
                  key={exchange.id}
                  className="flex items-center justify-between gap-3 py-2 text-[13px]"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{label}</span>
                    <span className="text-xs text-text-muted">
                      {formatShortDate(new Date(`${exchange.exchangedOn}T12:00:00Z`))}
                    </span>
                  </span>
                  {open ? (
                    <Button
                      size="sm"
                      variant="danger"
                      aria-label={`Excluir a troca de ${label}`}
                      disabled={remove.isPending}
                      onClick={async () => {
                        const sure = await ask({
                          title: `Excluir a troca de ${label}?`,
                          confirm: 'Excluir troca',
                        });
                        if (sure) remove.mutate(exchange.id);
                      }}
                    >
                      Excluir
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <dl className="space-y-1 border-t border-border pt-1 text-[13px]">
            {[
              ['Taxa média da lista', `${result.listRate.replace('.', ',')} ${base}`],
              ['Dólares trocados', usd(String(exchanged))],
              ['Gasto em dólar', usd(result.usdSpentMinor)],
              [
                left < 0n ? 'Gasto além do trocado' : 'Sobra em dólar',
                usd(String(left < 0n ? -left : left)),
              ],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt className="text-text-muted">{label}</dt>
                <dd className="font-mono text-xs">{value}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <p className="py-2 text-[13px] text-text-muted">
          Registre quando trocar dinheiro por dólar: a taxa vale para as compras desta lista.
        </p>
      )}
    </div>
  );
}
