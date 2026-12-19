'use client';

import { type CurrencyCode, averageRate } from '@ordely/domain';
import { useMutation } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { Field } from '@/components/ui/field';
import { MoneyInput } from '@/components/ui/money-input';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { useRefreshPurchasing } from '@/features/purchasing/refresh';
import { resultsApi } from './api';

const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

/** Troca da moeda da loja por dólar. Não é despesa: define a taxa dos dólares da lista. */
export function ExchangeSheet({
  cycleId,
  base,
  onClose,
}: {
  cycleId: string;
  base: CurrencyCode;
  onClose: () => void;
}) {
  const notify = useToast();
  const refresh = useRefreshPurchasing();
  const [paid, setPaid] = useState(0n);
  const [usd, setUsd] = useState(0n);
  const [date, setDate] = useState(today);
  const [problem, setProblem] = useState<string>();
  const [key] = useState(() => crypto.randomUUID());
  const rate = averageRate([{ paidMinor: paid, receivedMinor: usd }], base, 'USD');
  const save = useMutation({
    mutationFn: () =>
      resultsApi.addExchange(
        cycleId,
        { paidMinor: String(paid), usdMinor: String(usd), exchangedOn: date },
        key,
      ),
    onSuccess: async () => {
      await refresh();
      notify('Troca registrada.');
      onClose();
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const found =
      paid === 0n
        ? 'Informe quanto você pagou.'
        : usd === 0n
          ? 'Informe quantos dólares recebeu.'
          : !date
            ? 'Informe a data.'
            : undefined;
    setProblem(found);
    if (!found) save.mutate();
  }

  return (
    <Sheet
      open
      title="Troca de câmbio"
      onClose={onClose}
      footer={
        <Button type="submit" form="exchange" variant="primary" disabled={save.isPending}>
          {save.isPending ? 'Salvando…' : 'Registrar troca'}
        </Button>
      }
    >
      <form id="exchange" noValidate className="flex flex-col gap-3" onSubmit={submit}>
        <p className="text-text-muted">
          Não é despesa. A taxa das trocas passa a valer para as compras e despesas em dólar desta
          lista, inclusive as já registradas.
        </p>
        <Field label={`Você pagou (${base})`} required>
          <MoneyInput label="Você pagou" currency={base} value={paid} onChange={setPaid} />
        </Field>
        <Field label="Você recebeu (USD)" required>
          <MoneyInput label="Você recebeu" currency="USD" value={usd} onChange={setUsd} />
        </Field>
        {rate ? (
          <p role="status" className="text-[13px] text-text-muted">
            1 USD saiu por {rate.replace('.', ',')} {base}.
          </p>
        ) : null}
        <DateField label="Data" required value={date} onChange={setDate} />
        <FormError message={problem ?? save.error?.message} />
      </form>
    </Sheet>
  );
}
