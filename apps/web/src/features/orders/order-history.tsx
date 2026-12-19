'use client';

import type { OrderDto } from '@ordely/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Panel } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/field';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { QueryState } from '@/features/settings/section';
import { formatDate } from '@/lib/format';
import { ordersApi } from './api';
import { describeEvent } from './history';

/** A linha do tempo do pedido, com as anotações de quem atende. */
export function OrderHistory({
  order,
  editable,
  className,
}: {
  order: OrderDto;
  editable: boolean;
  className?: string;
}) {
  const [noting, setNoting] = useState(false);
  const history = useQuery({
    // A versão na chave relê o histórico quando o pedido muda.
    queryKey: ['orders', 'history', order.id, order.version],
    queryFn: () => ordersApi.history(order.id),
  });
  return (
    <Panel
      title="Histórico"
      {...(className ? { className } : {})}
      action={
        editable ? (
          <Button size="sm" onClick={() => setNoting(true)}>
            Anotar
          </Button>
        ) : null
      }
    >
      {history.data ? (
        <ol className="row-list">
          {[...history.data].reverse().map((event) => (
            <li key={event.id} className="flex gap-3 py-2.5 text-[13px]">
              <span className="w-20 shrink-0 text-text-muted">
                {formatDate(new Date(event.occurredAt), new Date())}
              </span>
              <span className="min-w-0 whitespace-pre-wrap break-words">
                {describeEvent(event, order.currency)}
                {event.actorName ? (
                  <span className="block text-xs text-text-muted">{event.actorName}</span>
                ) : null}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <QueryState error={history.error} onRetry={() => history.refetch()} />
      )}
      {noting ? <NoteSheet orderId={order.id} onClose={() => setNoting(false)} /> : null}
    </Panel>
  );
}

function NoteSheet({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const notify = useToast();
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string>();
  const add = useMutation({
    mutationFn: () => ordersApi.addNote(orderId, { text }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['orders', 'history', orderId] });
      notify('Anotação registrada.');
      onClose();
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    const found = text.trim() ? undefined : 'Escreva a anotação.';
    setProblem(found);
    if (!found) add.mutate();
  }
  return (
    <Sheet
      open
      title="Anotar no histórico"
      onClose={onClose}
      footer={
        <Button type="submit" form="order-note" variant="primary" disabled={add.isPending}>
          Registrar anotação
        </Button>
      }
    >
      <form id="order-note" noValidate className="flex flex-col gap-3" onSubmit={submit}>
        <Field
          label="Anotação"
          required
          hint="Fica no histórico com seu nome e não pode ser apagada."
        >
          <Textarea
            maxLength={500}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </Field>
        <FormError message={problem ?? add.error?.message} />
      </form>
    </Sheet>
  );
}
