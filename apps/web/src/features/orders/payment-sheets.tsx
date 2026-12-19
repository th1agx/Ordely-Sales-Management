'use client';

import type { OrderDto, PaymentDto, PaymentMethodDto } from '@ordely/contracts';
import { useMutation } from '@tanstack/react-query';
import { type FormEvent, type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ChoiceGroup } from '@/components/ui/choice';
import { DateField } from '@/components/ui/date-field';
import { Field, Input } from '@/components/ui/field';
import { MoneyInput } from '@/components/ui/money-input';
import { QuantityStepper } from '@/components/ui/quantity-stepper';
import { Sheet } from '@/components/ui/sheet';
import { FormError } from '@/features/auth/auth-shell';
import { ordersApi } from './api';
import { useSession } from '@/features/session/session-gate';
import { acceptedMethods, amountIn, asCurrency, balanceOf, withUsd } from './labels';
import { Usd, useUsd } from './usd';

const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

interface SheetProps {
  order: OrderDto;
  onClose: () => void;
  onSaved: (order: OrderDto, message: string) => void;
}

function ActionSheet({
  title,
  submit,
  pending,
  error,
  destructive = false,
  onClose,
  onSubmit,
  children,
}: {
  title: string;
  submit: string;
  pending: boolean;
  error: string | undefined;
  destructive?: boolean;
  onClose: () => void;
  onSubmit: () => void;
  children: ReactNode;
}) {
  const send = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };
  return (
    <Sheet
      open
      title={title}
      onClose={onClose}
      footer={
        <Button
          type="submit"
          form="order-action"
          variant={destructive ? 'destructive' : 'primary'}
          disabled={pending}
        >
          {pending ? 'Salvando…' : submit}
        </Button>
      }
    >
      <form id="order-action" noValidate className="flex flex-col gap-3" onSubmit={send}>
        {children}
        <FormError message={error} />
      </form>
    </Sheet>
  );
}

export function PaymentSheet({ order, onClose, onSaved }: SheetProps) {
  const balance = balanceOf(order);
  const [value, setValue] = useState(balance);
  const { organization } = useSession();
  const methods = acceptedMethods(organization.paymentMethods);
  const [method, setMethod] = useState<PaymentMethodDto>(() => methods[0]!.value);
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState('');
  const [transactionId, setTransactionId] = useState('');
  // Vale para esta folha: repetir o envio não registra o pagamento duas vezes.
  const [key] = useState(() => crypto.randomUUID());
  const pay = useMutation({
    mutationFn: () =>
      ordersApi.pay(
        order.id,
        {
          amountMinor: String(value),
          method,
          // Meio-dia mantém a data escolhida em qualquer fuso do Brasil.
          ...(date && date !== today()
            ? { paidAt: new Date(`${date}T12:00:00-03:00`).toISOString() }
            : {}),
          notes,
          transactionId: transactionId.trim(),
        },
        key,
      ),
    onSuccess: (saved) => onSaved(saved, 'Pagamento registrado.'),
  });
  const amount = amountIn(order.currency);
  const usd = useUsd(order.currency);
  const tooMuch = value > balance;

  return (
    <ActionSheet
      title="Registrar pagamento"
      submit="Registrar pagamento"
      pending={pay.isPending}
      error={tooMuch ? `O saldo é ${amount(balance)}.` : (pay.error?.message ?? undefined)}
      onClose={onClose}
      onSubmit={() => {
        if (value > 0n && !tooMuch) pay.mutate();
      }}
    >
      <Field
        label="Valor"
        required
        hint={`Saldo do pedido: ${withUsd(amount(balance), usd(balance))}`}
      >
        <MoneyInput
          label="Valor"
          currency={asCurrency(order.currency)}
          value={value}
          onChange={setValue}
        />
      </Field>
      <Usd minor={value} currency={order.currency} />
      <ChoiceGroup label="Forma" required value={method} options={methods} onChange={setMethod} />
      <DateField label="Data" required max={today()} value={date} onChange={setDate} />
      <Field
        label="Código da transação"
        hint="Opcional. O ID do Pix (começa com E) ou o NSU do comprovante, para achar o pagamento depois."
      >
        <Input
          maxLength={100}
          autoComplete="off"
          spellCheck={false}
          className="font-mono"
          value={transactionId}
          onChange={(event) => setTransactionId(event.target.value)}
        />
      </Field>
      <Field label="Observação">
        <Input maxLength={300} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </Field>
    </ActionSheet>
  );
}

type StockDecision = 'return' | 'writeoff';

/** Unidades já compradas para o pedido: ao cancelar, as entregues voltam e entram na conta. */
const unitsHeld = (order: OrderDto) =>
  order.items.reduce((sum, item) => sum + item.allocatedQuantity, 0);

const wasDelivered = (order: OrderDto) => order.items.some((item) => item.deliveredQuantity > 0);

const canCancelOrder = (order: OrderDto) => order.lifecycle === 'confirmed';

/** O que fazer com as unidades compradas para um pedido que vai ser cancelado. */
function StockChoice({
  units,
  value,
  onChange,
}: {
  units: number;
  value: StockDecision;
  onChange: (value: StockDecision) => void;
}) {
  return (
    <ChoiceGroup
      stacked
      required
      label={`${units === 1 ? 'A unidade' : `As ${units} unidades`} deste pedido`}
      value={value}
      options={[
        { value: 'return', label: 'Voltam ao estoque, como sobra para outros pedidos' },
        { value: 'writeoff', label: 'Não voltam: dar baixa (perda)' },
      ]}
      onChange={onChange}
    />
  );
}

/**
 * Devolver ao cliente. O que foi pago pelo link do Mercado Pago volta pelo próprio provedor; o
 * resto só se registra. Pergunta, na mesma folha, se o pedido é cancelado e o que acontece com os
 * itens já comprados (PRODUCT §6.15).
 */
export function RefundSheet({
  order,
  payment,
  onClose,
  onSaved,
}: SheetProps & { payment: PaymentDto }) {
  const rest = BigInt(payment.refundableMinor);
  const viaProvider = payment.refundVia !== null;
  const cancelable = canCancelOrder(order);
  const units = unitsHeld(order);
  const [value, setValue] = useState(rest);
  const [notes, setNotes] = useState('');
  const [cancelOrder, setCancelOrder] = useState<'no' | 'yes'>('no');
  const [stock, setStock] = useState<StockDecision>('return');
  const [problem, setProblem] = useState<string>();
  const [key] = useState(() => crypto.randomUUID());
  const cancelling = cancelOrder === 'yes';
  const paid = BigInt(order.paidMinor);
  const anyProvider = order.payments.some((other) => other.refundVia !== null);
  const refund = useMutation({
    mutationFn: () =>
      cancelling
        ? ordersApi.cancel(order.id, {
            paid: 'refund',
            ...(wasDelivered(order) ? { returned: true } : {}),
            ...(anyProvider ? { viaProvider: true } : {}),
            ...(units > 0 ? { stock } : {}),
            reason: notes,
          })
        : ordersApi.refund(
            order.id,
            payment.id,
            { amountMinor: String(value), notes, ...(viaProvider ? { viaProvider: true } : {}) },
            key,
          ),
    onSuccess: (saved) =>
      onSaved(
        saved,
        cancelling
          ? 'Pedido cancelado e valor devolvido.'
          : viaProvider
            ? 'Valor devolvido ao cliente.'
            : 'Estorno registrado.',
      ),
  });
  const amount = amountIn(order.currency);
  const usd = useUsd(order.currency);
  const tooMuch = !cancelling && value > rest;

  return (
    <ActionSheet
      title={viaProvider ? 'Devolver ao cliente' : 'Registrar estorno'}
      submit={
        cancelling
          ? 'Devolver e cancelar pedido'
          : viaProvider
            ? 'Devolver ao cliente'
            : 'Registrar estorno'
      }
      destructive={cancelling}
      pending={refund.isPending}
      error={
        problem ??
        (tooMuch ? `Resta ${amount(rest)} deste pagamento.` : (refund.error?.message ?? undefined))
      }
      onClose={onClose}
      onSubmit={() => {
        const found =
          cancelling && units > 0 && stock === 'writeoff' && !notes.trim()
            ? 'Diga por que as unidades não voltam ao estoque.'
            : undefined;
        setProblem(found);
        if (!found && (cancelling || (value > 0n && !tooMuch))) refund.mutate();
      }}
    >
      <p className="text-text-muted">
        {viaProvider
          ? 'O dinheiro volta ao cliente pelo Mercado Pago, no mesmo meio em que ele pagou, e o estorno entra no pedido. Isso não se desfaz.'
          : 'A Ordely registra o estorno e o pagamento continua no histórico. O dinheiro você devolve ao cliente por conta própria.'}
      </p>
      {cancelling ? (
        <p>
          Serão devolvidos <strong className="font-mono">{amount(paid)}</strong>, todos os
          pagamentos do pedido.
          {anyProvider
            ? ' O que foi pago pelo link volta pelo Mercado Pago; o resto você devolve por conta própria.'
            : ''}
        </p>
      ) : (
        <>
          <Field
            label="Valor devolvido"
            required
            hint={`Resta deste pagamento: ${withUsd(amount(rest), usd(rest))}`}
          >
            <MoneyInput
              label="Valor devolvido"
              currency={asCurrency(order.currency)}
              value={value}
              onChange={setValue}
            />
          </Field>
          <Usd minor={value} currency={order.currency} />
        </>
      )}
      {cancelable ? (
        <ChoiceGroup
          stacked
          label="O pedido continua?"
          required
          value={cancelOrder}
          options={[
            { value: 'no', label: 'Sim, o pedido continua' },
            {
              value: 'yes',
              label: wasDelivered(order)
                ? 'Não, o cliente devolveu: cancelar o pedido'
                : 'Não, cancelar o pedido',
            },
          ]}
          onChange={(next) => {
            setCancelOrder(next);
            setProblem(undefined);
          }}
        />
      ) : null}
      {cancelling && units > 0 ? (
        <StockChoice units={units} value={stock} onChange={setStock} />
      ) : null}
      <Field label="Motivo" required={cancelling && stock === 'writeoff'}>
        <Input maxLength={300} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </Field>
    </ActionSheet>
  );
}

export function CancelSheet({ order, onClose, onSaved }: SheetProps) {
  const paid = BigInt(order.paidMinor);
  const units = unitsHeld(order);
  const anyProvider = order.payments.some((payment) => payment.refundVia !== null);
  const [decision, setDecision] = useState<'refund' | 'keep' | null>(null);
  const [stock, setStock] = useState<StockDecision>('return');
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string>();
  const cancel = useMutation({
    mutationFn: () =>
      ordersApi.cancel(order.id, {
        ...(paid > 0n && decision ? { paid: decision } : {}),
        ...(wasDelivered(order) ? { returned: true } : {}),
        ...(decision === 'refund' && anyProvider ? { viaProvider: true } : {}),
        ...(units > 0 ? { stock } : {}),
        reason,
      }),
    onSuccess: (saved) => onSaved(saved, 'Pedido cancelado.'),
  });
  const amount = amountIn(order.currency);
  const usd = useUsd(order.currency);

  return (
    <ActionSheet
      title={
        wasDelivered(order)
          ? `Devolução do pedido #${order.number}`
          : `Cancelar pedido #${order.number}?`
      }
      submit={wasDelivered(order) ? 'Registrar devolução' : 'Cancelar pedido'}
      destructive
      pending={cancel.isPending}
      error={problem ?? cancel.error?.message}
      onClose={onClose}
      onSubmit={() => {
        const found =
          paid > 0n && !decision
            ? 'Escolha o que fazer com o valor pago.'
            : decision === 'keep' && !reason.trim()
              ? 'Diga por que o valor fica retido.'
              : units > 0 && stock === 'writeoff' && !reason.trim()
                ? 'Diga por que as unidades não voltam ao estoque.'
                : undefined;
        setProblem(found);
        if (!found) cancel.mutate();
      }}
    >
      <p className="text-text-muted">
        {wasDelivered(order)
          ? 'O cliente devolve o que recebeu: as entregas são desfeitas e o pedido é cancelado. Isso não se desfaz.'
          : 'O pedido sai da lista de compras. Isso não se desfaz.'}
      </p>
      {paid > 0n ? (
        <ChoiceGroup
          stacked
          label={`Já foram pagos ${withUsd(amount(paid), usd(paid))}`}
          required
          value={decision}
          options={[
            {
              value: 'refund',
              label: anyProvider
                ? `Devolver ${amount(paid)} ao cliente`
                : `Estornar ${amount(paid)}`,
            },
            { value: 'keep', label: 'Manter o valor recebido' },
          ]}
          onChange={(value) => {
            setDecision(value);
            setProblem(undefined);
          }}
        />
      ) : null}
      {decision === 'refund' && anyProvider ? (
        <p className="text-[13px] text-text-muted">
          O que foi pago pelo link volta ao cliente pelo Mercado Pago. O resto você devolve por
          conta própria.
        </p>
      ) : null}
      {units > 0 ? <StockChoice units={units} value={stock} onChange={setStock} /> : null}
      <Field label="Motivo" required={decision === 'keep' || (stock === 'writeoff' && units > 0)}>
        <Input maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />
      </Field>
    </ActionSheet>
  );
}

/** O cliente devolve só alguns itens já entregues: o pedido encolhe e o valor pode voltar. */
export function PartialReturnSheet({ order, onClose, onSaved }: SheetProps) {
  const delivered = order.items.filter((item) => item.deliveredQuantity > 0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [stock, setStock] = useState<StockDecision>('return');
  const [reason, setReason] = useState('');
  const [refund, setRefund] = useState<bigint | null>(null);
  const [problem, setProblem] = useState<string>();
  const amount = amountIn(order.currency);
  const units = delivered.reduce((sum, item) => sum + (counts[item.id] ?? 0), 0);
  const worth = delivered.reduce(
    (sum, item) =>
      sum +
      (BigInt(item.unitPriceMinor) + BigInt(item.unitFeeMinor)) * BigInt(counts[item.id] ?? 0),
    0n,
  );
  const paid = BigInt(order.paidMinor);
  const newTotal = BigInt(order.totalMinor) - worth;
  const least = paid > newTotal ? paid - newTotal : 0n;
  const suggested = worth < paid ? worth : paid;
  const value = refund ?? (suggested > least ? suggested : least);
  const everything = order.items.every((item) => (counts[item.id] ?? 0) >= item.quantity);
  const viaProvider = order.payments.some((payment) => payment.refundVia !== null);
  const send = useMutation({
    mutationFn: () =>
      ordersApi.giveBack(order.id, {
        items: delivered.flatMap((item) =>
          (counts[item.id] ?? 0) > 0 ? [{ itemId: item.id, quantity: counts[item.id]! }] : [],
        ),
        refundMinor: String(value),
        ...(viaProvider ? { viaProvider: true } : {}),
        stock,
        reason,
      }),
    onSuccess: (saved) => onSaved(saved, 'Devolução registrada.'),
  });

  return (
    <ActionSheet
      title={`Devolução de itens do pedido #${order.number}`}
      submit="Registrar devolução"
      destructive
      pending={send.isPending}
      error={problem ?? send.error?.message}
      onClose={onClose}
      onSubmit={() => {
        const found =
          units === 0
            ? 'Escolha ao menos uma unidade devolvida.'
            : everything
              ? 'Devolveu tudo: use a devolução do pedido inteiro.'
              : value > paid
                ? `O cliente pagou ${amount(paid)}.`
                : value < least
                  ? `Devolva pelo menos ${amount(least)}: o pedido novo vale ${amount(newTotal)}.`
                  : stock === 'writeoff' && !reason.trim()
                    ? 'Diga por que as unidades não voltam ao estoque.'
                    : undefined;
        setProblem(found);
        if (!found) send.mutate();
      }}
    >
      <p className="text-text-muted">
        As unidades devolvidas saem do pedido, que fica menor. Isso não se desfaz.
      </p>
      <div className="divide-y divide-border">
        {delivered.map((item) => (
          <div key={item.id} className="py-2">
            <p className="mb-1 font-semibold">{item.productName}</p>
            <QuantityStepper
              label={`Devolvidas de ${item.deliveredQuantity} entregues`}
              value={counts[item.id] ?? 0}
              min={0}
              max={item.deliveredQuantity}
              onChange={(next) => {
                setCounts((current) => ({ ...current, [item.id]: next }));
                setRefund(null);
                setProblem(undefined);
              }}
            />
          </div>
        ))}
      </div>
      {units > 0 ? (
        <p>
          Pedido passa de <strong className="font-mono">{amount(BigInt(order.totalMinor))}</strong>{' '}
          para <strong className="font-mono">{amount(newTotal)}</strong>.
        </p>
      ) : null}
      {paid > 0n ? (
        <Field
          label="Valor devolvido ao cliente"
          hint={`Pago: ${amount(paid)}${least > 0n ? ` · mínimo ${amount(least)}` : ''}`}
        >
          <MoneyInput
            label="Valor devolvido ao cliente"
            currency={asCurrency(order.currency)}
            value={value}
            onChange={(next) => {
              setRefund(next);
              setProblem(undefined);
            }}
          />
        </Field>
      ) : null}
      {paid > 0n && viaProvider ? (
        <p className="text-[13px] text-text-muted">
          O que foi pago pelo link volta ao cliente pelo Mercado Pago; o resto você devolve por
          conta própria.
        </p>
      ) : null}
      {units > 0 ? <StockChoice units={units} value={stock} onChange={setStock} /> : null}
      <Field label="Motivo" required={stock === 'writeoff'}>
        <Input maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />
      </Field>
    </ActionSheet>
  );
}
