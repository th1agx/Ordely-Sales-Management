import type { OrderDto } from '@ordely/contracts';
import { Check } from 'lucide-react';
import { formatShortDate } from '@/lib/format';
import { balanceOf } from './labels';

/** Do pedido ao recebimento, com o que há em cada etapa; a destacada é a que pede ação. */
export function stagesOf(order: OrderDto, amount: (minor: string | bigint) => string) {
  const units = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const bought = order.items.reduce((sum, item) => sum + item.allocatedQuantity, 0);
  const delivered = order.items.reduce((sum, item) => sum + item.deliveredQuantity, 0);
  const balance = balanceOf(order);
  const total = BigInt(order.totalMinor);
  const draft = order.lifecycle === 'draft';
  // A primeira etapa incompleta; o que já foi comprado e não saiu pede entrega antes do resto.
  const now = draft ? 0 : bought > delivered ? 2 : bought < units ? 1 : balance > 0n ? 3 : -1;
  const share = (done: number) => (units === 0 ? 0 : done / units);
  const paid = draft
    ? 0
    : balance <= 0n
      ? 1
      : total === 0n
        ? 0
        : Number(((total - balance) * 100n) / total) / 100;
  return [
    {
      title: 'Pedido',
      note: draft ? 'rascunho' : `registrado em ${formatShortDate(new Date(order.createdAt))}`,
      done: draft ? 0 : 1,
    },
    { title: 'Compra', note: `${bought} de ${units} un.`, done: share(bought) },
    { title: 'Entrega', note: `${delivered} de ${units} un.`, done: share(delivered) },
    {
      title: 'Recebimento',
      note: draft ? '–' : balance > 0n ? `falta ${amount(balance)}` : 'nada a receber',
      done: paid,
    },
  ].map((stage, index) => ({
    ...stage,
    done: Math.min(1, Math.max(0, stage.done)),
    current: index === now,
  }));
}

/**
 * O caminho do pedido (DESIGN §6): um trecho por etapa, preenchido na medida do que já andou, com
 * a marca de concluída, a de agora ou a de por vir. `compact` é a versão do trilho, sem as notas.
 */
export function OrderStages({
  order,
  amount,
  compact = false,
}: {
  order: OrderDto;
  amount: (minor: string | bigint) => string;
  compact?: boolean;
}) {
  if (order.lifecycle === 'cancelled') return null;
  return (
    <ol
      aria-label="Etapas do pedido"
      className={
        compact
          ? 'grid grid-cols-4 gap-1.5'
          : 'mt-4 grid grid-cols-2 gap-x-2 gap-y-3 sm:grid-cols-4'
      }
    >
      {stagesOf(order, amount).map((stage) => {
        const complete = stage.done === 1;
        return (
          <li
            key={stage.title}
            aria-current={stage.current ? 'step' : undefined}
            className="min-w-0"
          >
            <span aria-hidden className="block h-1 overflow-hidden rounded-sm bg-border">
              <span
                className={`flow-fill block h-full ${complete ? 'bg-success' : 'bg-accent'}`}
                style={{ transform: `scaleX(${stage.done})` }}
              />
            </span>
            <span className={`flex min-w-0 items-center gap-2 ${compact ? 'mt-1.5' : 'mt-2.5'}`}>
              {compact ? null : (
                <span
                  aria-hidden
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                    complete
                      ? 'bg-success text-on-accent'
                      : stage.current
                        ? 'flow-now bg-accent'
                        : 'border-2 border-border-strong'
                  }`}
                >
                  {complete ? (
                    <Check size={13} strokeWidth={3} />
                  ) : stage.current ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-on-accent" />
                  ) : null}
                </span>
              )}
              <span
                className={`truncate font-semibold ${compact ? 'text-[12px]' : 'text-[13px]'} ${
                  stage.current ? 'text-accent-text' : complete ? '' : 'text-text-muted'
                }`}
              >
                {stage.title}
                {complete ? <span className="sr-only">, concluído</span> : null}
              </span>
            </span>
            {compact ? null : (
              <span className="mt-0.5 block truncate pl-7 text-[12px] text-text-muted">
                {stage.note}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
