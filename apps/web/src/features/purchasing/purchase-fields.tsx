'use client';

import type { PurchaseInput } from '@ordely/contracts';
import { type CurrencyCode, divideRoundHalfAwayFromZero } from '@ordely/domain';
import { useState } from 'react';
import { ChoiceGroup } from '@/components/ui/choice';
import { Field, Input } from '@/components/ui/field';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import { amountIn } from '@/features/orders/labels';
import { currencyOptions } from '@/lib/currencies';
import { parseRateInput } from './list-logic';

/** Como o custo é digitado: de cada unidade ou o total pago pela compra. */
export type CostEntry = 'unit' | 'total';

export interface PurchaseValues {
  quantity: number;
  unitCostMinor: bigint;
  currency: CurrencyCode;
  rate: string;
  /** Sem ele, o custo é o de cada unidade. */
  costEntry?: CostEntry;
  /** O total pago, quando se digita o total. */
  totalMinor?: bigint;
}

/**
 * O custo de cada unidade que a compra grava. Pelo total, é o total dividido pela quantidade,
 * arredondado meio para cima na menor unidade da moeda (PRODUCT §6.5).
 */
export function unitCostOf(values: PurchaseValues): bigint {
  if (values.costEntry !== 'total') return values.unitCostMinor;
  if (values.quantity < 1) return 0n;
  return divideRoundHalfAwayFromZero(values.totalMinor ?? 0n, BigInt(values.quantity));
}

/**
 * Quanto o total gravado (custo de cada unidade × quantidade) difere do total digitado: zero
 * quando divide certo, poucos centavos quando não divide. Só existe pelo total.
 */
export function totalDifference(values: PurchaseValues): bigint {
  if (values.costEntry !== 'total') return 0n;
  return unitCostOf(values) * BigInt(values.quantity) - (values.totalMinor ?? 0n);
}

export type Rates = Partial<Record<string, string>>;

export function usePurchaseValues(initial: Omit<PurchaseValues, 'rate'>, rates: Rates) {
  const [values, setValues] = useState<PurchaseValues>(() => ({
    ...initial,
    rate: rates[initial.currency]?.replace('.', ',') ?? '',
  }));
  const change = (patch: Partial<PurchaseValues>) =>
    setValues((current) => ({
      ...current,
      ...patch,
      // Trocar a moeda traz a última taxa usada nela.
      ...(patch.currency ? { rate: rates[patch.currency]?.replace('.', ',') ?? '' } : {}),
    }));
  return [values, change] as const;
}

/** O que falta para enviar, ou os dados prontos. */
export function purchaseInput(
  productId: string,
  values: PurchaseValues,
  base: CurrencyCode,
): { problem: string } | { input: PurchaseInput } {
  if (values.quantity < 1) return { problem: 'Informe a quantidade.' };
  const unitCostMinor = unitCostOf(values);
  if (values.costEntry === 'total') {
    if ((values.totalMinor ?? 0n) === 0n) return { problem: 'Informe o total pago.' };
    if (unitCostMinor === 0n) {
      return { problem: 'O total é pequeno demais para dividir entre as unidades.' };
    }
  } else if (unitCostMinor === 0n) {
    return { problem: 'Informe o custo de cada unidade.' };
  }
  const rate = values.currency === base ? undefined : parseRateInput(values.rate);
  if (rate === null) return { problem: 'Informe a taxa de câmbio.' };
  return {
    input: {
      productId,
      quantity: values.quantity,
      unitCost: { amountMinor: String(unitCostMinor), currency: values.currency },
      ...(rate ? { exchangeRate: rate } : {}),
    },
  };
}

const ENTRIES = [
  { value: 'unit', label: 'Por unidade' },
  { value: 'total', label: 'Pelo total' },
] as const;

/** Pelo total, mostra o custo de cada unidade e, quando não divide certo, a diferença. */
function TotalNote({ values }: { values: PurchaseValues }) {
  if (values.costEntry !== 'total' || values.quantity < 1 || !values.totalMinor) return null;
  const amount = amountIn(values.currency);
  const unit = unitCostOf(values);
  const difference = totalDifference(values);
  return (
    <p role="status" className="text-[13px] text-text-muted">
      {unit === 0n
        ? 'O total é pequeno demais para dividir entre as unidades.'
        : `${amount(unit)} por unidade.`}
      {difference === 0n || unit === 0n
        ? ''
        : ` Fica ${amount(unit * BigInt(values.quantity))} no total, ${amount(difference < 0n ? -difference : difference)} a ${difference < 0n ? 'menos' : 'mais'} que o digitado.`}
    </p>
  );
}

export function PurchaseFields({
  values,
  base,
  listRate = null,
  onChange,
}: {
  values: PurchaseValues;
  base: CurrencyCode;
  /** Taxa das trocas da lista: com ela, a do dólar não é digitada. */
  listRate?: string | null;
  onChange: (patch: Partial<PurchaseValues>) => void;
}) {
  return (
    <>
      <div className="grid grid-cols-[96px_1fr] gap-2">
        <Field label="Quantidade" required>
          <Input
            inputMode="numeric"
            className="text-center"
            value={values.quantity || ''}
            onFocus={(event) => event.target.select()}
            onChange={(event) =>
              onChange({ quantity: Number(event.target.value.replace(/\D/g, '').slice(0, 5)) })
            }
          />
        </Field>
        {values.costEntry === 'total' ? (
          <Field label="Total pago" required>
            <MoneyInput
              label="Total pago"
              currency={values.currency}
              value={values.totalMinor ?? 0n}
              onChange={(totalMinor) => onChange({ totalMinor })}
            />
          </Field>
        ) : (
          <Field label="Custo de cada unidade" required>
            <MoneyInput
              label="Custo de cada unidade"
              currency={values.currency}
              value={values.unitCostMinor}
              onChange={(unitCostMinor) => onChange({ unitCostMinor })}
            />
          </Field>
        )}
      </div>
      <ChoiceGroup
        label="Informar o custo"
        value={values.costEntry ?? 'unit'}
        options={ENTRIES}
        onChange={(costEntry) =>
          // Ao trocar, o outro campo já nasce com a conta do que estava digitado.
          onChange(
            costEntry === 'total'
              ? { costEntry, totalMinor: values.unitCostMinor * BigInt(values.quantity) }
              : { costEntry, unitCostMinor: unitCostOf(values) },
          )
        }
      />
      <TotalNote values={values} />
      <div className="grid grid-cols-[96px_1fr] gap-2">
        <Select
          showLabel
          label="Moeda"
          required
          value={values.currency}
          options={currencyOptions}
          onChange={(currency) => onChange({ currency })}
        />
        {values.currency === base ? null : (
          <Field label={`Taxa: 1 ${values.currency} em ${base}`} required>
            <Input
              inputMode="decimal"
              value={values.rate}
              readOnly={values.currency === 'USD' && listRate !== null}
              onChange={(event) => onChange({ rate: event.target.value })}
            />
          </Field>
        )}
      </div>
      {values.currency === 'USD' && listRate !== null ? (
        <p className="text-[13px] text-text-muted">Taxa das trocas de câmbio desta lista.</p>
      ) : null}
    </>
  );
}
