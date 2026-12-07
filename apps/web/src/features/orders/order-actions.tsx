'use client';

import type { OrderDto, PaymentDto } from '@ordely/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import type { Action } from '@/components/ui/actions';
import { useToast } from '@/components/ui/toast';
import { useSession } from '@/features/session/session-gate';
import { ORDERS_KEY, orderKey, ordersApi } from './api';
import { DeliverySheet, waitingDelivery } from './delivery';
import { amountIn, balanceOf } from './labels';
import { linkAvailable } from './payment-link';
import { PaymentLinkSheet } from './payment-link-sheet';
import { CancelSheet, PartialReturnSheet, PaymentSheet, RefundSheet } from './payment-sheets';
import { orderSummaryText, whatsappUrl } from './share';
import { ShareSheet } from './share-sheet';
import { useUsdRate } from './usd';

type Panel =
  'payment' | 'link' | 'share' | 'cancel' | 'partial' | 'delivery' | { refund: PaymentDto } | null;

/** Atualiza as telas depois de uma mudança no pedido. */
export function useApplyOrder() {
  const queryClient = useQueryClient();
  const notify = useToast();
  return (saved: OrderDto, message: string) => {
    queryClient.setQueryData(orderKey(saved.id), saved);
    void queryClient.invalidateQueries({ queryKey: ORDERS_KEY });
    // Entregas, liberações e cancelamentos mudam a lista de compras e as sobras.
    void queryClient.invalidateQueries({ queryKey: ['purchasing'] });
    notify(message);
  };
}

/**
 * As ações de um pedido e as folhas que elas abrem, usadas na ficha e no trilho da lista. A
 * primeira ação principal que valer fica à vista: confirmar, entregar ou receber.
 */
export function useOrderActions(order: OrderDto, extra: Action[] = []) {
  const { organization, can, hasFeature } = useSession();
  const selling = can('sales.write');
  const delivering = can('delivery.write');
  const [panel, setPanel] = useState<Panel>(null);
  const close = () => setPanel(null);
  const notify = useToast();
  const usdRate = useUsdRate();
  const applyOrder = useApplyOrder();
  const apply = (saved: OrderDto, message: string) => {
    applyOrder(saved, message);
    close();
  };
  const confirm = useMutation({
    mutationFn: () => ordersApi.confirm(order.id),
    onSuccess: (saved) => apply(saved, 'Pedido confirmado.'),
    onError: (error) => notify(error.message, 'error'),
  });

  const draft = order.lifecycle === 'draft';
  const cancelled = order.lifecycle === 'cancelled';
  const balance = balanceOf(order);
  const anyDelivered = order.items.some((item) => item.deliveredQuantity > 0);
  const deliverable =
    delivering &&
    order.lifecycle === 'confirmed' &&
    order.items.some((item) => waitingDelivery(item) > 0);
  const phone = order.customer.whatsapp ?? order.customer.phone;
  // O pagamento mais recente que ainda tem valor a devolver.
  const refundable = [...order.payments]
    .reverse()
    .find((payment) => payment.refundOfPaymentId === null && payment.refundableMinor !== '0');

  const actions: (Action | false)[] = [
    draft &&
      selling && {
        label: 'Confirmar pedido',
        primary: true,
        disabled: confirm.isPending,
        onSelect: () => confirm.mutate(),
      },
    deliverable && {
      label: 'Confirmar entrega',
      primary: true,
      onSelect: () => setPanel('delivery'),
    },
    balance > 0n &&
      selling && {
        label: 'Registrar pagamento',
        primary: true,
        onSelect: () => setPanel('payment'),
      },
    selling &&
      !draft &&
      !!refundable && {
        label: refundable.refundVia ? 'Devolver ao cliente' : 'Estornar pagamento',
        onSelect: () => setPanel({ refund: refundable }),
      },
    selling &&
      hasFeature('paymentLink') &&
      linkAvailable(order) && { label: 'Link de pagamento', onSelect: () => setPanel('link') },
    !!phone && { label: 'WhatsApp', href: whatsappUrl(phone, ''), external: true },
    { label: 'Enviar proposta', onSelect: () => setPanel('share') },
    selling && { label: 'Duplicar', href: `/pedidos/novo?copiar=${order.id}` },
    ...extra,
    !cancelled && selling && { label: 'Editar', href: `/pedidos/${order.number}/editar` },
    anyDelivered &&
      !cancelled &&
      selling && { label: 'Devolução de alguns itens', onSelect: () => setPanel('partial') },
    !cancelled &&
      selling && {
        label: anyDelivered ? 'Devolução do pedido inteiro' : 'Cancelar pedido',
        danger: true,
        onSelect: () => setPanel('cancel'),
      },
  ];

  const sheets: ReactNode = (
    <>
      {panel === 'payment' ? <PaymentSheet order={order} onClose={close} onSaved={apply} /> : null}
      {panel !== null && typeof panel === 'object' ? (
        <RefundSheet order={order} payment={panel.refund} onClose={close} onSaved={apply} />
      ) : null}
      {panel === 'link' ? <PaymentLinkSheet order={order} onClose={close} /> : null}
      {panel === 'cancel' ? <CancelSheet order={order} onClose={close} onSaved={apply} /> : null}
      {panel === 'partial' ? (
        <PartialReturnSheet order={order} onClose={close} onSaved={apply} />
      ) : null}
      {panel === 'delivery' ? (
        <DeliverySheet order={order} onClose={close} onSaved={apply} />
      ) : null}
      {panel === 'share' ? (
        <ShareSheet
          title="Enviar proposta"
          text={orderSummaryText(order, organization, usdRate)}
          phone={phone}
          onClose={close}
        />
      ) : null}
    </>
  );

  return {
    actions,
    sheets,
    amount: amountIn(order.currency),
    open: setPanel,
    apply,
  };
}
