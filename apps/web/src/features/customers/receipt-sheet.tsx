'use client';

import type { OrderSummaryDto, PaymentMethodDto } from '@ordely/contracts';
import { distributeReceipt } from '@ordely/domain';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ChoiceGroup } from '@/components/ui/choice';
import { DateField } from '@/components/ui/date-field';
import { Field, Input } from '@/components/ui/field';
import { MoneyInput } from '@/components/ui/money-input';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { ORDERS_KEY, ordersApi } from '@/features/orders/api';
import { acceptedMethods, amountIn, asCurrency, balanceOf } from '@/features/orders/labels';
import { useSession } from '@/features/session/session-gate';
import { formatShortDate } from '@/lib/format';

const FORM_ID = 'receipt';

const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

const sum = (values: Iterable<bigint>) => [...values].reduce((total, value) => total + value, 0n);

/**
 * Um valor recebido de um cliente que paga vários pedidos de uma vez. A Ordely reparte do pedido
 * mais antigo ao mais novo (PRODUCT §6.8); quem registra pode ajustar o que cabe a cada um antes
 * de confirmar. Sem crédito de cliente: o valor não passa da soma dos saldos.
 */
export function ReceiptSheet({
  customer,
  orders,
  onClose,
}: {
  customer: { id: string; name: string };
  /** Os pedidos do cliente com saldo. */
  orders: OrderSummaryDto[];
  onClose: () => void;
}) {
  const { organization } = useSession();
  const queryClient = useQueryClient();
  const notify = useToast();
  const amount = amountIn(organization.baseCurrency);
  const currency = asCurrency(organization.baseCurrency);
  const methods = acceptedMethods(organization.paymentMethods);

  const open = orders
    .filter((order) => order.lifecycle === 'confirmed' && balanceOf(order) > 0n)
    .sort((a, b) => a.number - b.number);
  const balances = open.map((order) => ({
    orderId: order.id,
    orderNumber: order.number,
    balanceMinor: balanceOf(order),
  }));
  const owed = sum(balances.map((balance) => balance.balanceMinor));

  const [value, setValue] = useState(owed);
  // O ajuste manual: enquanto não existe, o valor é repartido sozinho.
  const [manual, setManual] = useState<Map<string, bigint> | null>(null);
  const [method, setMethod] = useState<PaymentMethodDto>(() => methods[0]!.value);
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState('');
  // Vale para esta folha: repetir o envio não registra duas vezes.
  const [key] = useState(() => crypto.randomUUID());

  const automatic = new Map(
    distributeReceipt(value > owed ? owed : value, balances).shares.map((share) => [
      share.orderId,
      share.amountMinor,
    ]),
  );
  const shares = manual ?? automatic;
  const total = manual ? sum(manual.values()) : value;
  const tooMuch = value > owed;

  function changeShare(orderId: string, balance: bigint, next: bigint) {
    const updated = new Map(shares);
    updated.set(orderId, next > balance ? balance : next);
    setManual(updated);
    setValue(sum(updated.values()));
  }

  const receive = useMutation({
    mutationFn: () =>
      ordersApi.receive(
        customer.id,
        {
          amountMinor: String(total),
          method,
          // Meio-dia mantém a data escolhida em qualquer fuso do Brasil.
          ...(date && date !== today()
            ? { paidAt: new Date(`${date}T12:00:00-03:00`).toISOString() }
            : {}),
          notes,
          ...(manual
            ? {
                shares: [...manual]
                  .filter(([, share]) => share > 0n)
                  .map(([orderId, share]) => ({ orderId, amountMinor: String(share) })),
              }
            : {}),
        },
        key,
      ),
    onSuccess: async (saved) => {
      // Pagamentos mudam pedidos, saldos do cliente, financeiro e painel.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ORDERS_KEY }),
        queryClient.invalidateQueries({ queryKey: ['purchasing'] }),
        queryClient.invalidateQueries({ queryKey: ['customers'] }),
      ]);
      const count = saved.payments.length;
      notify(
        `${amount(saved.amountMinor)} recebidos em ${count} ${count === 1 ? 'pedido' : 'pedidos'}.`,
      );
      onClose();
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (total > 0n && !tooMuch) receive.mutate();
  }

  return (
    <Sheet
      open
      title="Receber"
      description={customer.name}
      onClose={onClose}
      footer={
        <Button
          type="submit"
          form={FORM_ID}
          variant="primary"
          disabled={receive.isPending || total === 0n || tooMuch}
        >
          {receive.isPending ? 'Salvando…' : `Registrar ${amount(total)}`}
        </Button>
      }
    >
      <form id={FORM_ID} noValidate className="flex flex-col gap-3" onSubmit={submit}>
        <Field
          label="Valor recebido"
          required
          hint={`${customer.name} deve ${amount(owed)} em ${open.length} ${open.length === 1 ? 'pedido' : 'pedidos'}.`}
          error={tooMuch ? `O cliente deve ${amount(owed)} no total.` : undefined}
        >
          <MoneyInput
            label="Valor recebido"
            currency={currency}
            value={value}
            onChange={(next) => {
              setValue(next);
              setManual(null);
            }}
          />
        </Field>

        <section aria-label="Como o valor é repartido">
          <h3 className="font-display flex min-h-10 items-center text-[14px] font-semibold">
            Em quais pedidos
          </h3>
          <p className="mb-1 text-xs text-text-muted">
            Do mais antigo ao mais novo. Mude um valor para repartir de outro jeito.
          </p>
          <ul className="row-list">
            {open.map((order) => {
              const balance = balanceOf(order);
              const share = shares.get(order.id) ?? 0n;
              return (
                <li key={order.id} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold">
                      Pedido #{order.number}
                      <span className="ml-2 text-xs font-normal text-text-muted">
                        {formatShortDate(new Date(order.createdAt))}
                      </span>
                    </span>
                    <span className="block text-xs text-text-muted">
                      saldo {amount(balance)}
                      {share === balance
                        ? ' · quita o pedido'
                        : share > 0n
                          ? ` · fica ${amount(balance - share)}`
                          : ''}
                    </span>
                  </span>
                  <span className="w-36 shrink-0">
                    <MoneyInput
                      label={`Valor no pedido #${order.number}`}
                      currency={currency}
                      value={share}
                      onChange={(next) => changeShare(order.id, balance, next)}
                    />
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <ChoiceGroup label="Forma" required value={method} options={methods} onChange={setMethod} />
        <DateField label="Data" required max={today()} value={date} onChange={setDate} />
        <Field label="Observação">
          <Input maxLength={300} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </Field>
        <FormError message={receive.error?.message} />
      </form>
    </Sheet>
  );
}
