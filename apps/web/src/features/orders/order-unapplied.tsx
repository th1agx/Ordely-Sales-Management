'use client';

import type { OrderDto } from '@ordely/contracts';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { useToast } from '@/components/ui/toast';
import { providerNames } from '@/features/settings/payments-api';
import { formatDate } from '@/lib/format';
import { ordersApi } from './api';

/**
 * Dinheiro que o cliente pagou pelo link quando o pedido já estava cancelado ou quitado: não
 * entrou no pedido, e alguém da loja precisa devolver ou acertar. Fica aqui até ser resolvido.
 */
export function UnappliedPayments({
  order,
  amount,
  editable,
  onResolved,
}: {
  order: OrderDto;
  amount: (minor: string | bigint) => string;
  editable: boolean;
  onResolved: (saved: OrderDto, message: string) => void;
}) {
  const ask = useConfirm();
  const notify = useToast();
  const resolve = useMutation({
    mutationFn: (payment: OrderDto['unappliedPayments'][number]) =>
      ordersApi.resolveUnapplied(order.id, {
        provider: payment.provider,
        providerPaymentId: payment.providerPaymentId,
      }),
    onSuccess: (saved) => onResolved(saved, 'Pagamento marcado como resolvido.'),
    onError: (error) => notify(error.message, 'error'),
  });
  if (order.unappliedPayments.length === 0) return null;
  const now = new Date();

  return (
    <div role="status" className="mb-4 rounded-md border border-warning px-4 py-3 text-[14px]">
      <p className="font-semibold text-warning">
        {order.unappliedPayments.length === 1
          ? 'Um pagamento pelo link não entrou no pedido'
          : 'Pagamentos pelo link que não entraram no pedido'}
      </p>
      <p>
        O cliente pagou quando o pedido já estava cancelado ou quitado. Devolva o valor pelo
        provedor ou acerte com o cliente.
      </p>
      <ul className="mt-2 flex flex-col gap-2">
        {order.unappliedPayments.map((payment) => (
          <li
            key={`${payment.provider}:${payment.providerPaymentId}`}
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <span>
              {amount(payment.amountMinor)} pelo {providerNames[payment.provider]},{' '}
              {formatDate(new Date(payment.occurredAt), now)}. Pagamento{' '}
              <span className="inline-block max-w-full break-all">{payment.providerPaymentId}</span>
              .
            </span>
            {editable ? (
              <Button
                size="sm"
                disabled={resolve.isPending}
                onClick={async () => {
                  const sure = await ask({
                    title: 'Marcar como resolvido?',
                    text: 'Faça isso depois de devolver o valor ao cliente ou de acertar com ele. O aviso sai do pedido e fica no histórico.',
                    confirm: 'Marcar como resolvido',
                  });
                  if (sure) resolve.mutate(payment);
                }}
              >
                Marcar como resolvido
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
