'use client';

import type { ProposalDto } from '@ordely/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { PageHeader, Panel } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/checkbox';
import { DateField } from '@/components/ui/date-field';
import { Disclosure } from '@/components/ui/disclosure';
import { Field, Input, RequiredNote } from '@/components/ui/field';
import { PageSkeleton } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { QueryState } from '@/features/settings/section';
import { formatShortDate } from '@/lib/format';
import { PROPOSAL_KEY, purchasingApi } from './api';
import { OrderPicker, toggled } from './order-picker';
import { useRefreshPurchasing } from './refresh';

const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

export function NewCycleScreen() {
  const proposal = useQuery({
    queryKey: PROPOSAL_KEY,
    queryFn: purchasingApi.proposal,
    staleTime: 0,
  });
  if (proposal.data) return <NewCycleForm proposal={proposal.data} />;
  return proposal.error ? (
    <QueryState error={proposal.error} onRetry={() => proposal.refetch()} />
  ) : (
    <PageSkeleton />
  );
}

function NewCycleForm({ proposal }: { proposal: ProposalDto }) {
  const router = useRouter();
  const notify = useToast();
  const refresh = useRefreshPurchasing();
  const [name, setName] = useState(
    () => `Compra de ${formatShortDate(new Date(`${today()}T12:00:00Z`))}`,
  );
  const [date, setDate] = useState(today);
  const [skippedOrders, setSkippedOrders] = useState<Set<string>>(new Set());
  const [skippedProducts, setSkippedProducts] = useState<Set<string>>(new Set());
  const [problem, setProblem] = useState<string>();

  const chosen = proposal.orders.filter((order) => !skippedOrders.has(order.orderId));
  const products = new Map<string, { name: string; units: number }>();
  for (const item of chosen.flatMap((order) => order.items)) {
    const current = products.get(item.productId);
    products.set(item.productId, {
      name: item.productName,
      units: (current?.units ?? 0) + item.pending,
    });
  }
  const units = [...products]
    .filter(([id]) => !skippedProducts.has(id))
    .reduce((sum, [, product]) => sum + product.units, 0);

  const create = useMutation({
    mutationFn: () =>
      purchasingApi.createCycle({
        name,
        startsOn: date,
        excludeOrderIds: [...skippedOrders],
        excludeProductIds: [...skippedProducts],
      }),
    onSuccess: async (cycle) => {
      await refresh();
      notify('Lista criada.');
      router.replace(`/compras/${cycle.number}`);
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = !name.trim() ? 'Dê um nome à lista.' : !date ? 'Informe a data.' : undefined;
    setProblem(found);
    if (!found) create.mutate();
  }

  return (
    <form noValidate className="mx-auto max-w-[680px]" onSubmit={submit}>
      <PageHeader
        title="Nova lista de compras"
        back={{ href: '/compras', label: 'Compras' }}
        description={`${units} ${units === 1 ? 'unidade' : 'unidades'} a comprar`}
      />
      <div className="flex flex-col gap-4">
        <RequiredNote />
        <div className="grid grid-cols-[1fr_170px] gap-3">
          <Field label="Nome da lista" required>
            <Input maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <DateField label="Data" required value={date} onChange={setDate} />
        </div>

        {proposal.orders.length === 0 ? (
          <p className="text-text-muted">
            Nenhum pedido esperando compra fora de outra lista. Dá para criar a lista vazia e
            registrar compras nela.
          </p>
        ) : (
          <>
            <Panel title="Pedidos que entram" label="Pedidos">
              <OrderPicker
                orders={proposal.orders}
                excluded={skippedOrders}
                onToggle={(id) => setSkippedOrders((current) => toggled(current, id))}
              />
            </Panel>
            <div className="border-t border-border-strong py-1">
              <Disclosure
                title={`Tirar produtos (${products.size - skippedProducts.size} na lista)`}
              >
                <ul className="pb-2">
                  {[...products].map(([id, product]) => (
                    <li key={id}>
                      <CheckRow
                        checked={!skippedProducts.has(id)}
                        onChange={() => setSkippedProducts((current) => toggled(current, id))}
                      >
                        <span className="min-w-0 flex-1 truncate">{product.name}</span>
                        <span className="font-mono text-xs text-text-muted">
                          {product.units} un.
                        </span>
                      </CheckRow>
                    </li>
                  ))}
                </ul>
              </Disclosure>
            </div>
          </>
        )}

        <FormError message={problem ?? create.error?.message} />
        <Button type="submit" variant="primary" disabled={create.isPending}>
          {create.isPending ? 'Criando…' : 'Criar lista'}
        </Button>
      </div>
    </form>
  );
}
