'use client';

import {
  type CycleDto,
  type CycleRowDto,
  MAX_BATCH_PURCHASES,
  type PurchaseInput,
} from '@ordely/contracts';
import { type CurrencyCode, money } from '@ordely/domain';
import { useMutation } from '@tanstack/react-query';
import { type FormEvent, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { MoneyInput } from '@/components/ui/money-input';
import { ProductPhoto } from '@/components/ui/product-photo';
import { Select } from '@/components/ui/select';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { ApiError } from '@/lib/api';
import { currencyOptions } from '@/lib/currencies';
import { formatMoney } from '@/lib/format';
import { purchasingApi } from './api';
import {
  type BatchDraft,
  type BatchEntry,
  EMPTY_ENTRY,
  TOO_MANY,
  batchRows,
  changeCurrency,
  checkBatch,
  lineValues,
  loadDraft,
  newDraft,
  rateText,
  saveDraft,
} from './batch-logic';
import { previewPurchase, waitingFor } from './list-logic';
import { useRefreshPurchasing } from './refresh';

const FORM = 'batch-purchase';
const rowId = (productId: string) => `compra-${productId}`;

/** Tudo o que falta comprar na lista, com um campo em cada produto e um só envio. */
export function BatchPurchaseSheet({
  cycle,
  base,
  onClose,
}: {
  cycle: CycleDto;
  base: CurrencyCode;
  onClose: () => void;
}) {
  const notify = useToast();
  const refresh = useRefreshPurchasing();
  const rows = batchRows(cycle.rows);
  const rates = cycle.suggestedRates;
  const fresh = () => newDraft(rows, base, rates, crypto.randomUUID());
  const [start, setStart] = useState(() => {
    const saved = loadDraft(cycle.id);
    return { draft: saved ?? fresh(), restored: saved !== null };
  });
  const [draft, setDraft] = useState(start.draft);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string>();
  const result = checkBatch(rows, draft, base);
  const count = rows.filter((row) => lineValues(row, draft).quantity > 0).length;

  // O que foi digitado sobrevive ao fechamento da tela.
  useEffect(() => {
    if (draft !== start.draft) saveDraft(cycle.id, draft);
  }, [cycle.id, draft, start.draft]);

  const buy = useMutation({
    mutationFn: (purchases: PurchaseInput[]) =>
      purchasingApi.buyMany(cycle.id, { purchases }, draft.key),
    onSuccess: async ({ ids }) => {
      saveDraft(cycle.id, null);
      await refresh();
      notify(ids.length === 1 ? 'Compra registrada.' : `${ids.length} compras registradas.`);
      onClose();
    },
    onError: async (error, purchases) => {
      if (!(error instanceof ApiError)) return setProblem(error.message);
      if (error.code === 'IDEMPOTENCY_CONFLICT') {
        // Um envio anterior chegou ao servidor sem a resposta voltar.
        await refresh();
        setDraft((current) => ({ ...current, key: crypto.randomUUID() }));
        return setProblem(
          'Parte destas compras já tinha sido registrada. Confira o que ainda falta e envie de novo.',
        );
      }
      const found: Record<string, string> = {};
      for (const field of error.fields) {
        const index = /^purchases\.(\d+)\./.exec(field.path)?.[1];
        const productId = index && purchases[Number(index)]?.productId;
        if (productId) found[productId] = field.message;
      }
      setProblems(found);
      setProblem(
        Object.keys(found).length > 0
          ? 'Nenhuma compra foi registrada. Corrija os produtos marcados.'
          : (error.fields[0]?.message ?? error.message),
      );
    },
  });

  const edit = (productId: string, patch: (entry: BatchEntry) => BatchEntry) => {
    setProblems((current) =>
      Object.fromEntries(Object.entries(current).filter(([id]) => id !== productId)),
    );
    setProblem(undefined);
    setDraft((current) => ({
      ...current,
      entries: {
        ...current.entries,
        [productId]: patch(current.entries[productId] ?? EMPTY_ENTRY),
      },
    }));
  };

  function discard() {
    saveDraft(cycle.id, null);
    const draft = fresh();
    setStart({ draft, restored: false });
    setDraft(draft);
    setProblems({});
    setProblem(undefined);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setProblems(result.problems);
    const first = rows.find((row) => result.problems[row.productId]);
    const blocked = first
      ? 'Nenhuma compra foi registrada. Corrija os produtos marcados.'
      : count === 0
        ? 'Preencha a quantidade de pelo menos um produto.'
        : count > MAX_BATCH_PURCHASES
          ? TOO_MANY
          : undefined;
    setProblem(blocked);
    if (first) {
      document.getElementById(rowId(first.productId))?.scrollIntoView({ block: 'center' });
    }
    if (!blocked) buy.mutate(result.purchases);
  }

  return (
    <Sheet
      open
      title="Registrar várias compras"
      description={cycle.name}
      onClose={onClose}
      footer={
        rows.length > 0 ? (
          <>
            <div className="flex w-full flex-col gap-2">
              <FormError message={problem} />
              {result.units > 0 ? (
                <p className="flex justify-between gap-3 text-[13px]" aria-live="polite">
                  <span className="text-text-muted">{result.units} un.</span>
                  <strong className="font-mono">
                    {formatMoney(money(result.totalMinor, base))}
                  </strong>
                </p>
              ) : null}
            </div>
            <Button type="submit" form={FORM} variant="primary" disabled={buy.isPending}>
              {buy.isPending
                ? 'Registrando…'
                : count === 0
                  ? 'Registrar compras'
                  : count === 1
                    ? 'Registrar 1 compra'
                    : `Registrar ${count} compras`}
            </Button>
          </>
        ) : undefined
      }
    >
      {rows.length === 0 ? (
        <p className="text-text-muted">Não falta comprar nada nesta lista.</p>
      ) : (
        <form
          id={FORM}
          noValidate
          onSubmit={submit}
          // Enter num campo não envia a lista pela metade.
          onKeyDown={(event) => {
            if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
              event.preventDefault();
            }
          }}
        >
          <p className="mb-3 text-[13px] text-text-muted">
            Preencha só o que comprou. O custo vem com o estimado: confira antes.
            {cycle.listRate
              ? ` Em dólar, vale a taxa das trocas da lista: ${cycle.listRate.replace('.', ',')}.`
              : ''}
          </p>
          {start.restored ? (
            <div className="mb-3 flex items-center justify-between gap-2 rounded-md bg-surface-subtle py-1 pr-1 pl-3">
              <p className="text-[13px]">Voltamos ao que você tinha digitado.</p>
              <Button size="sm" onClick={discard}>
                Limpar
              </Button>
            </div>
          ) : null}
          <CurrencyFields
            label="Moeda"
            base={base}
            currency={draft.currency}
            rate={draft.rate}
            onCurrency={(currency) => {
              setProblem(undefined);
              setDraft((current) => changeCurrency(current, currency, rates));
            }}
            onRate={(rate) => {
              setProblem(undefined);
              setProblems({});
              setDraft((current) => ({ ...current, rate }));
            }}
          />
          <ul className="mt-4 border-t border-border">
            {rows.map((row) => (
              <Line
                key={row.productId}
                row={row}
                draft={draft}
                base={base}
                problem={problems[row.productId]}
                onChange={(patch) => edit(row.productId, patch)}
                rates={rates}
              />
            ))}
          </ul>
        </form>
      )}
    </Sheet>
  );
}

function CurrencyFields({
  label,
  base,
  currency,
  rate,
  onCurrency,
  onRate,
}: {
  label: string;
  base: CurrencyCode;
  currency: CurrencyCode;
  rate: string;
  onCurrency: (currency: CurrencyCode) => void;
  onRate: (rate: string) => void;
}) {
  return (
    <div className="grid grid-cols-[96px_1fr] gap-2">
      <Select
        showLabel
        label={label}
        value={currency}
        options={currencyOptions}
        onChange={onCurrency}
      />
      {currency === base ? null : (
        <Field label={`Taxa: 1 ${currency} em ${base}`} required>
          <Input
            inputMode="decimal"
            value={rate}
            onChange={(event) => onRate(event.target.value)}
          />
        </Field>
      )}
    </div>
  );
}

function Line({
  row,
  draft,
  base,
  rates,
  problem,
  onChange,
}: {
  row: CycleRowDto;
  draft: BatchDraft;
  base: CurrencyCode;
  rates: CycleDto['suggestedRates'];
  problem: string | undefined;
  onChange: (patch: (entry: BatchEntry) => BatchEntry) => void;
}) {
  const values = lineValues(row, draft);
  const own = values.entry.own;
  const waiting = waitingFor(row);
  const preview = values.quantity > 0 ? previewPurchase(row.demands, values.quantity) : undefined;
  const receivers = preview?.lines
    .filter((line) => line.receives > 0)
    .map((line) => `${line.demand.customerName.split(' ')[0]} ${line.receives}`);

  return (
    <li id={rowId(row.productId)} className="border-b border-border py-3">
      <div role="group" aria-label={row.name} className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <ProductPhoto product={row} size="sm" />
          <p className="min-w-0 flex-1">
            <span className="line-clamp-2 text-[14px] font-semibold leading-5">{row.name}</span>
            <span className="block truncate text-xs text-text-muted">
              {row.missing === 1 ? 'falta 1' : `faltam ${row.missing}`}
              {waiting ? ` · ${waiting}` : ''}
            </span>
          </p>
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={own !== undefined}
            onClick={() =>
              onChange(({ own: current, cost, ...entry }) =>
                // Trocar de moeda descarta o custo digitado, que era na anterior.
                current
                  ? entry
                  : {
                      ...entry,
                      ...(cost === undefined ? {} : { cost }),
                      own: { currency: values.currency, rate: values.rate },
                    },
              )
            }
          >
            {own ? 'Usar a moeda geral' : 'Outra moeda'}
          </Button>
        </div>
        <div className="grid grid-cols-[96px_1fr] items-start gap-2">
          <Field label="Quantidade">
            <Input
              inputMode="numeric"
              autoComplete="off"
              className="text-center"
              value={values.entry.quantity}
              onChange={(event) => {
                const quantity = event.target.value.replace(/\D/g, '').slice(0, 5);
                onChange((entry) => ({ ...entry, quantity }));
              }}
            />
          </Field>
          <Field label={`Custo de cada unidade${values.estimated ? ' (estimado)' : ''}`}>
            <MoneyInput
              label="Custo de cada unidade"
              currency={values.currency}
              value={values.unitCostMinor}
              onChange={(cost) => onChange((entry) => ({ ...entry, cost: String(cost) }))}
            />
          </Field>
        </div>
        {own ? (
          <CurrencyFields
            label="Moeda deste produto"
            base={base}
            currency={own.currency}
            rate={own.rate}
            onCurrency={(currency) =>
              onChange(({ quantity }) => ({
                quantity,
                own: { currency, rate: rateText(rates, currency) },
              }))
            }
            onRate={(rate) =>
              onChange((entry) => ({ ...entry, own: { currency: values.currency, rate } }))
            }
          />
        ) : null}
        {preview ? (
          <p className="text-xs text-text-muted">
            {[
              receivers?.length ? `Recebem: ${receivers.join(', ')}` : '',
              preview.surplus > 0
                ? `${preview.surplus} ${preview.surplus === 1 ? 'vira' : 'viram'} sobra`
                : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        ) : null}
        <FormError message={problem} />
      </div>
    </li>
  );
}
