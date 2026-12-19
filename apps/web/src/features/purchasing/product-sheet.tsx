'use client';

import type { CycleDto, CycleRowDto, DemandDto, PurchaseDto } from '@ordely/contracts';
import { type CurrencyCode, isCurrencyCode } from '@ordely/domain';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { FieldLabel } from '@/components/ui/field';
import { MoneyInput } from '@/components/ui/money-input';
import { QuantityStepper } from '@/components/ui/quantity-stepper';
import { Select } from '@/components/ui/select';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { amountIn } from '@/features/orders/labels';
import { currencyOptions } from '@/lib/currencies';
import { formatDate } from '@/lib/format';
import { purchasingApi } from './api';
import { previewPurchase } from './list-logic';
import { PurchaseFields, purchaseInput, usePurchaseValues } from './purchase-fields';
import { useRefreshPurchasing } from './refresh';

const asCurrency = (code: string | undefined, fallback: CurrencyCode): CurrencyCode =>
  code && isCurrencyCode(code) ? code : fallback;

const heading = 'mb-1 mt-6 text-[13px] font-semibold';

type Step = { purchase: PurchaseDto } | { moveFrom: string } | null;

/** Quem pode receber unidades tiradas de um pedido: os outros que ainda esperam. */
const targetsOf = (row: CycleRowDto, from: DemandDto) =>
  row.demands.filter((other) => other.itemId !== from.itemId && other.pending > 0);

/** O produto na lista: registrar compra primeiro; depois quem espera, compras e opções. */
export function ProductSheet({
  cycle,
  row,
  base,
  fixing,
  onClose,
}: {
  cycle: CycleDto;
  row: CycleRowDto;
  base: CurrencyCode;
  /** Abre direto na correção desta compra. */
  fixing?: string | undefined;
  onClose: () => void;
}) {
  const open = cycle.status === 'open';
  const [step, setStep] = useState<Step>(() => {
    const purchase = row.purchases.find((found) => found.id === fixing);
    return purchase ? { purchase } : null;
  });
  const toProduct = () => setStep(null);
  const back = { label: row.name, onClick: toProduct };

  // Corrigir uma compra e mover unidades são etapas do mesmo painel.
  if (step && 'purchase' in step) {
    return (
      <Sheet open title="Corrigir compra" description={row.name} back={back} onClose={onClose}>
        <EditPurchase
          key={step.purchase.id}
          purchase={step.purchase}
          base={base}
          rates={cycle.suggestedRates}
          listRate={cycle.listRate}
          onDone={toProduct}
        />
      </Sheet>
    );
  }
  if (step) {
    const from = row.demands.find((demand) => demand.itemId === step.moveFrom);
    const targets = from ? targetsOf(row, from) : [];
    if (from && from.allocated > from.delivered && targets.length > 0) {
      return (
        <Sheet
          open
          title="Mover unidades"
          description={`De ${from.customerName} #${from.orderNumber}`}
          back={back}
          onClose={onClose}
        >
          <Move
            from={from}
            movable={from.allocated - from.delivered}
            targets={targets}
            onDone={toProduct}
          />
        </Sheet>
      );
    }
  }

  return (
    <Sheet
      open
      title={row.name}
      description={`${row.sku} · faltam ${row.missing} de ${row.needed}${
        row.unavailable ? ' · indisponível' : ''
      }`}
      onClose={onClose}
    >
      {open ? (
        <NewPurchase
          // O formulário recomeça quando a lista muda.
          key={`${row.missing}-${row.purchases.length}`}
          cycle={cycle}
          row={row}
          base={base}
          onClose={onClose}
        />
      ) : null}
      <Demands row={row} editable={open} onMove={(moveFrom) => setStep({ moveFrom })} />
      {row.purchases.length > 0 ? (
        <Purchases
          row={row}
          base={base}
          editable={open}
          onEdit={(purchase) => setStep({ purchase })}
        />
      ) : null}
      {open ? <Options key={row.productId} cycle={cycle} row={row} base={base} /> : null}
    </Sheet>
  );
}

function NewPurchase({
  cycle,
  row,
  base,
  onClose,
}: {
  cycle: CycleDto;
  row: CycleRowDto;
  base: CurrencyCode;
  onClose: () => void;
}) {
  const notify = useToast();
  const refresh = useRefreshPurchasing();
  const last = row.purchases.at(-1)?.unitCost;
  // Com quantidade, custo e moeda preenchidos, registrar é um toque só.
  const suggestion = last ?? row.estimatedUnitCost;
  const [values, change] = usePurchaseValues(
    {
      quantity: row.missing || 1,
      unitCostMinor: BigInt(suggestion?.amountMinor ?? 0),
      currency: asCurrency(suggestion?.currency, base),
    },
    cycle.suggestedRates,
  );
  const [key] = useState(() => crypto.randomUUID());
  const [problem, setProblem] = useState<string>();
  const buy = useMutation({
    mutationFn: (input: Parameters<typeof purchasingApi.buy>[1]) =>
      purchasingApi.buy(cycle.id, input, key),
    onSuccess: async ({ id }) => {
      await refresh();
      notify(`Compra de ${values.quantity} un. registrada.`, {
        label: 'Desfazer',
        run: () => {
          void purchasingApi
            .removePurchase(id)
            .then(refresh)
            .catch((error: Error) => notify(error.message, 'error'));
        },
      });
      onClose();
    },
  });
  const preview = previewPurchase(row.demands, values.quantity);

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = purchaseInput(row.productId, values, base);
    setProblem('problem' in result ? result.problem : undefined);
    if ('input' in result) buy.mutate(result.input);
  }

  return (
    <form noValidate className="flex flex-col gap-3" onSubmit={submit}>
      <PurchaseFields values={values} base={base} listRate={cycle.listRate} onChange={change} />
      <div role="status" className="rounded-sm bg-surface-subtle p-3 text-[13px]">
        {preview.lines.length === 0 ? <p>Ninguém espera: fica como sobra.</p> : null}
        <ul>
          {preview.lines.map(({ demand, receives, stillPending }) => (
            <li key={demand.itemId} className="flex justify-between gap-3">
              <span className="truncate">
                {demand.customerName} <span className="text-text-muted">#{demand.orderNumber}</span>
              </span>
              <span className="shrink-0">
                recebe {receives}
                {stillPending > 0 ? `, faltará ${stillPending}` : ''}
              </span>
            </li>
          ))}
        </ul>
        {preview.lines.length > 0 && preview.surplus > 0 ? (
          <p>{preview.surplus} ficam como sobra.</p>
        ) : null}
        <p className="mt-1 text-xs text-text-muted">
          O pedido confirmado há mais tempo vem primeiro.
        </p>
      </div>
      <FormError message={problem ?? buy.error?.message} />
      <Button type="submit" variant="primary" disabled={buy.isPending}>
        {buy.isPending ? 'Registrando…' : 'Registrar compra'}
      </Button>
    </form>
  );
}

function EditPurchase({
  purchase,
  base,
  rates,
  listRate,
  onDone,
}: {
  purchase: PurchaseDto;
  base: CurrencyCode;
  rates: CycleDto['suggestedRates'];
  listRate: string | null;
  onDone: () => void;
}) {
  const notify = useToast();
  const refresh = useRefreshPurchasing();
  const currency = asCurrency(purchase.unitCost.currency, base);
  const [values, change] = usePurchaseValues(
    {
      quantity: purchase.quantity,
      unitCostMinor: BigInt(purchase.unitCost.amountMinor),
      currency,
    },
    { ...rates, [currency]: purchase.exchangeRate },
  );
  const [problem, setProblem] = useState<string>();
  const save = useMutation({
    mutationFn: (input: Parameters<typeof purchasingApi.updatePurchase>[1]) =>
      purchasingApi.updatePurchase(purchase.id, input),
    onSuccess: async () => {
      await refresh();
      notify('Compra corrigida.');
      onDone();
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = purchaseInput('', values, base);
    setProblem('problem' in result ? result.problem : undefined);
    // O produto da compra não muda: a API ignora o campo.
    if ('input' in result) save.mutate(result.input);
  }

  return (
    <form noValidate className="flex flex-col gap-3" onSubmit={submit}>
      <PurchaseFields values={values} base={base} listRate={listRate} onChange={change} />
      <FormError message={problem ?? save.error?.message} />
      <Button type="submit" variant="primary" disabled={save.isPending}>
        Salvar compra
      </Button>
    </form>
  );
}

function Demands({
  row,
  editable,
  onMove,
}: {
  row: CycleRowDto;
  editable: boolean;
  onMove: (itemId: string) => void;
}) {
  if (row.demands.length === 0) return null;
  return (
    <section aria-label="Pedidos">
      <h3 className={heading}>Pedidos</h3>
      <ul className="row-list">
        {row.demands.map((demand) => {
          const movable = demand.allocated - demand.delivered;
          return (
            <li key={demand.itemId} className="py-2.5 text-[13px]">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <Link
                    href={`/pedidos/${demand.orderNumber}`}
                    className="block truncate font-semibold"
                  >
                    {demand.customerName} #{demand.orderNumber}
                  </Link>
                  <span className="text-xs text-text-muted">
                    {demand.allocated} de {demand.quantity}{' '}
                    {demand.allocated === 1 ? 'comprado' : 'comprados'}
                    {demand.delivered > 0
                      ? `, ${demand.delivered} ${demand.delivered === 1 ? 'entregue' : 'entregues'}`
                      : ''}
                  </span>
                </span>
                {editable && movable > 0 && targetsOf(row, demand).length > 0 ? (
                  <Button size="sm" onClick={() => onMove(demand.itemId)}>
                    Mover
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Move({
  from,
  movable,
  targets,
  onDone,
}: {
  from: DemandDto;
  movable: number;
  targets: DemandDto[];
  onDone: () => void;
}) {
  const notify = useToast();
  const refresh = useRefreshPurchasing();
  const [targetId, setTargetId] = useState(targets[0]!.itemId);
  const target = targets.find((demand) => demand.itemId === targetId) ?? targets[0]!;
  const max = Math.min(movable, target.pending);
  const [quantity, setQuantity] = useState(1);
  const move = useMutation({
    mutationFn: () =>
      purchasingApi.move({
        fromItemId: from.itemId,
        toItemId: target.itemId,
        quantity: Math.min(quantity, max),
      }),
    onSuccess: async () => {
      await refresh();
      notify('Unidades movidas.');
      onDone();
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <Select
        showLabel
        label="Passar para"
        required
        value={target.itemId}
        options={targets.map((demand) => ({
          value: demand.itemId,
          label: `${demand.customerName} #${demand.orderNumber} (espera ${demand.pending})`,
        }))}
        onChange={setTargetId}
      />
      <div className="flex items-center justify-between gap-3">
        <FieldLabel required>Quantas unidades</FieldLabel>
        <QuantityStepper
          label="Unidades a mover"
          value={Math.min(quantity, max)}
          max={max}
          onChange={setQuantity}
        />
      </div>
      <FormError message={move.error?.message} />
      <Button variant="primary" disabled={move.isPending} onClick={() => move.mutate()}>
        Confirmar
      </Button>
    </div>
  );
}

function Purchases({
  row,
  base,
  editable,
  onEdit,
}: {
  row: CycleRowDto;
  base: CurrencyCode;
  editable: boolean;
  onEdit: (purchase: PurchaseDto) => void;
}) {
  const notify = useToast();
  const ask = useConfirm();
  const refresh = useRefreshPurchasing();
  const remove = useMutation({
    mutationFn: purchasingApi.removePurchase,
    onSuccess: async () => {
      await refresh();
      notify('Compra excluída.');
    },
  });
  return (
    <section aria-label="Compras">
      <h3 className={heading}>Compras</h3>
      <ul className="row-list">
        {row.purchases.map((purchase) => (
          <li key={purchase.id} className="py-2 text-[13px]">
            <div className="flex justify-between gap-3">
              <span>
                {purchase.quantity} ×{' '}
                {amountIn(purchase.unitCost.currency)(purchase.unitCost.amountMinor)}
                <span className="block text-xs text-text-muted">
                  {formatDate(new Date(purchase.purchasedAt), new Date())}
                  {purchase.unitCost.currency === base
                    ? ''
                    : ` · taxa ${purchase.exchangeRate.replace('.', ',')}`}
                </span>
              </span>
              <span className="font-mono text-xs">{amountIn(base)(purchase.costMinor)}</span>
            </div>
            {editable ? (
              <div className="mt-1 flex justify-end gap-1">
                <Button size="sm" onClick={() => onEdit(purchase)}>
                  Corrigir
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={remove.isPending}
                  onClick={async () => {
                    const sure = await ask({
                      title: 'Excluir esta compra?',
                      text: 'As unidades saem dos pedidos.',
                      confirm: 'Excluir compra',
                    });
                    if (sure) remove.mutate(purchase.id);
                  }}
                >
                  Excluir
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <FormError message={remove.error?.message} />
    </section>
  );
}

function Options({ cycle, row, base }: { cycle: CycleDto; row: CycleRowDto; base: CurrencyCode }) {
  const notify = useToast();
  const refresh = useRefreshPurchasing();
  const [cost, setCost] = useState(BigInt(row.estimatedUnitCost?.amountMinor ?? 0));
  const [currency, setCurrency] = useState(asCurrency(row.estimatedUnitCost?.currency, base));
  const update = useMutation({
    mutationFn: (input: Parameters<typeof purchasingApi.updateProduct>[2]) =>
      purchasingApi.updateProduct(cycle.id, row.productId, input),
    onSuccess: async () => {
      await refresh();
      notify('Lista atualizada.');
    },
  });
  return (
    <section aria-label="Estimativa e disponibilidade" className="flex flex-col gap-2">
      <h3 className={`${heading} mb-0`}>Estimativa nesta lista</h3>
      <div className="flex items-end gap-2">
        <Select
          label="Moeda da estimativa"
          className="w-24! shrink-0"
          value={currency}
          options={currencyOptions}
          onChange={setCurrency}
        />
        <div className="min-w-0 flex-1">
          <MoneyInput
            label="Custo estimado nesta lista"
            currency={currency}
            value={cost}
            onChange={setCost}
          />
        </div>
        <Button
          disabled={update.isPending}
          onClick={() =>
            update.mutate({
              estimatedCost: cost > 0n ? { amountMinor: String(cost), currency } : null,
            })
          }
        >
          Salvar
        </Button>
      </div>
      <Button
        className="self-start"
        disabled={update.isPending}
        onClick={() => update.mutate({ unavailable: !row.unavailable })}
      >
        {row.unavailable ? 'Voltou a estar disponível' : 'Marcar como indisponível'}
      </Button>
      <FormError message={update.error?.message} />
    </section>
  );
}
