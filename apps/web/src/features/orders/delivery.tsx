'use client';

import type { DeliveryDto, OrderDto, OrderItemDto } from '@ordely/contracts';
import { useMutation } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Panel } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { QuantityStepper } from '@/components/ui/quantity-stepper';
import { Sheet } from '@/components/ui/sheet';
import { FormError } from '@/features/auth/auth-shell';
import { formatDate } from '@/lib/format';
import { ordersApi } from './api';

export const waitingDelivery = (item: OrderItemDto) =>
  item.allocatedQuantity - item.deliveredQuantity;

interface Props {
  order: OrderDto;
  onClose: () => void;
  onSaved: (order: OrderDto, message: string) => void;
}

/** Por padrão sai tudo o que está pronto; dá para reduzir numa entrega parcial. */
export function DeliverySheet({ order, onClose, onSaved }: Props) {
  const ready = order.items.filter((item) => waitingDelivery(item) > 0);
  const [quantities, setQuantities] = useState<Record<string, number>>(() =>
    Object.fromEntries(ready.map((item) => [item.id, waitingDelivery(item)])),
  );
  const [key] = useState(() => crypto.randomUUID());
  const [problem, setProblem] = useState<string>();
  const items = ready.flatMap((item) => {
    const quantity = quantities[item.id] ?? 0;
    return quantity > 0 ? [{ itemId: item.id, quantity }] : [];
  });
  const total = items.reduce((sum, item) => sum + item.quantity, 0);
  const deliver = useMutation({
    mutationFn: () => ordersApi.deliver(order.id, items, key),
    onSuccess: (saved) => onSaved(saved, 'Entrega registrada.'),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = total === 0 ? 'Escolha o que será entregue.' : undefined;
    setProblem(found);
    if (!found) deliver.mutate();
  }

  return (
    <Sheet
      open
      title="Confirmar entrega"
      onClose={onClose}
      footer={
        <Button type="submit" form="delivery" variant="primary" disabled={deliver.isPending}>
          {deliver.isPending ? 'Salvando…' : `Entregar ${total} un.`}
        </Button>
      }
    >
      <form id="delivery" noValidate onSubmit={submit}>
        <ul className="row-list">
          {ready.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="block font-semibold">{item.productName}</span>
                <span className="text-xs text-text-muted">
                  {waitingDelivery(item)} prontas para entregar
                </span>
              </span>
              <QuantityStepper
                label={`Entregar de ${item.productName}`}
                value={quantities[item.id] ?? 0}
                min={0}
                max={waitingDelivery(item)}
                onChange={(quantity) => setQuantities({ ...quantities, [item.id]: quantity })}
              />
            </li>
          ))}
        </ul>
        <FormError message={problem ?? deliver.error?.message} />
      </form>
    </Sheet>
  );
}

/** Solta unidades compradas de um item: elas viram sobra. */
export function ReleaseSheet({ order, item, onClose, onSaved }: Props & { item: OrderItemDto }) {
  const max = waitingDelivery(item);
  const [quantity, setQuantity] = useState(max);
  const release = useMutation({
    mutationFn: () => ordersApi.release(order.id, item.id, quantity),
    onSuccess: (saved) => onSaved(saved, 'Unidades liberadas para a sobra.'),
  });
  return (
    <Sheet
      open
      title="Liberar unidades"
      onClose={onClose}
      footer={
        <Button variant="primary" disabled={release.isPending} onClick={() => release.mutate()}>
          Liberar {quantity} un.
        </Button>
      }
    >
      <p className="mb-3 text-text-muted">
        {item.productName}: as unidades saem deste pedido e ficam como sobra, para outro pedido ou
        para diminuir a quantidade aqui.
      </p>
      <QuantityStepper
        label="Unidades a liberar"
        value={quantity}
        max={max}
        onChange={setQuantity}
      />
      <FormError message={release.error?.message} />
    </Sheet>
  );
}

export function Deliveries({
  deliveries,
  pending,
  editable,
  onRevert,
}: {
  deliveries: DeliveryDto[];
  pending: boolean;
  editable: boolean;
  onRevert: (deliveryId: string) => void;
}) {
  if (deliveries.length === 0) return null;
  return (
    <Panel plain title="Entregas">
      <ul className="row-list">
        {deliveries.map((delivery) => (
          <li
            key={delivery.id}
            className="flex items-center justify-between gap-3 py-2.5 text-[13px]"
          >
            <span className={delivery.revertedAt ? 'text-text-muted line-through' : ''}>
              {delivery.items.map((item) => `${item.quantity}x ${item.productName}`).join(', ')}
              <span className="block text-xs text-text-muted">
                {formatDate(new Date(delivery.deliveredAt), new Date())}
                {delivery.deliveredByName ? ` · ${delivery.deliveredByName}` : ''}
              </span>
            </span>
            {delivery.revertedAt ? (
              <span className="shrink-0 text-xs text-text-muted">desfeita</span>
            ) : editable ? (
              <Button size="sm" disabled={pending} onClick={() => onRevert(delivery.id)}>
                Desfazer
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
