'use client';

import type { CurrencyCode } from '@ordely/domain';
import { useMutation } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { Field, Input } from '@/components/ui/field';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { parseRateInput } from '@/features/purchasing/list-logic';
import { currencyOptions } from '@/lib/currencies';
import type { Rates } from '@/features/purchasing/purchase-fields';
import { useRefreshPurchasing } from '@/features/purchasing/refresh';
import { resultsApi } from './api';

const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

/** Frete, taxas, passagem, hospedagem: de uma lista ou geral. */
export function ExpenseSheet({
  cycleId,
  base,
  rates,
  listRate = null,
  onClose,
}: {
  cycleId: string | null;
  base: CurrencyCode;
  rates: Rates;
  /** Taxa das trocas da lista: com ela, a do dólar não é digitada. */
  listRate?: string | null;
  onClose: () => void;
}) {
  const notify = useToast();
  const refresh = useRefreshPurchasing();
  const [description, setDescription] = useState('');
  const [value, setValue] = useState(0n);
  const [currency, setCurrency] = useState(base);
  const [rate, setRate] = useState('');
  const [date, setDate] = useState(today);
  const [problem, setProblem] = useState<string>();
  const [key] = useState(() => crypto.randomUUID());
  const save = useMutation({
    mutationFn: (exchangeRate: string | undefined) =>
      resultsApi.addExpense(
        {
          cycleId,
          description,
          amount: { amountMinor: String(value), currency },
          ...(exchangeRate ? { exchangeRate } : {}),
          incurredOn: date,
        },
        key,
      ),
    onSuccess: async () => {
      await refresh();
      notify('Despesa registrada.');
      onClose();
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const exchangeRate = currency === base ? undefined : parseRateInput(rate);
    const found = !description.trim()
      ? 'Descreva a despesa.'
      : value === 0n
        ? 'Informe o valor.'
        : exchangeRate === null
          ? 'Informe a taxa de câmbio.'
          : !date
            ? 'Informe a data.'
            : undefined;
    setProblem(found);
    if (!found) save.mutate(exchangeRate ?? undefined);
  }

  return (
    <Sheet
      open
      title={cycleId ? 'Despesa da lista' : 'Despesa geral'}
      onClose={onClose}
      footer={
        <Button type="submit" form="expense" variant="primary" disabled={save.isPending}>
          {save.isPending ? 'Salvando…' : 'Registrar despesa'}
        </Button>
      }
    >
      <form id="expense" noValidate className="flex flex-col gap-3" onSubmit={submit}>
        <p className="text-text-muted">
          {cycleId
            ? 'Entra no custo dos pedidos desta lista, na proporção do que foi comprado para cada um.'
            : 'Não entra no custo de nenhum pedido: aparece no resultado do período.'}
        </p>
        <Field label="Descrição" required>
          <Input
            maxLength={120}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <div className="grid grid-cols-[96px_1fr] gap-2">
          <Select
            showLabel
            label="Moeda"
            required
            value={currency}
            options={currencyOptions}
            onChange={(next) => {
              setCurrency(next);
              setRate(rates[next]?.replace('.', ',') ?? '');
            }}
          />
          <Field label="Valor" required>
            <MoneyInput label="Valor" currency={currency} value={value} onChange={setValue} />
          </Field>
        </div>
        {currency === base ? null : (
          <Field label={`Taxa: 1 ${currency} em ${base}`} required>
            <Input
              inputMode="decimal"
              value={rate}
              readOnly={currency === 'USD' && listRate !== null}
              onChange={(e) => setRate(e.target.value)}
            />
          </Field>
        )}
        {currency === 'USD' && listRate !== null ? (
          <p className="text-[13px] text-text-muted">Taxa das trocas de câmbio desta lista.</p>
        ) : null}
        <DateField label="Data" required value={date} onChange={setDate} />
        <FormError message={problem ?? save.error?.message} />
      </form>
    </Sheet>
  );
}
