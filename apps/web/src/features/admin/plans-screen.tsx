'use client';

import { type AdminPlansDto, type PlanCatalogDto, planCatalogSchema } from '@ordely/contracts';
import { FEATURES, type Feature, PLANS, PLAN_IDS, type PlanId } from '@ordely/domain';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { featureLabels } from '@/features/plans/labels';
import { adminApi, usePlans } from './api';
import { Board, Cell, Loaded } from './parts';
import { type Draft, changesOf, toCatalog, toDraft } from './plan-draft';

export function PlansScreen() {
  const plans = usePlans();
  return (
    <>
      <PageHeader title="Planos" />
      <p className="-mt-1 mb-3 text-[13px] text-text-muted">
        O que a Ordely vende. Limites e recursos valem na hora para quem está no plano; o preço
        aparece na tela de assinatura das lojas.
      </p>
      {/* A chave refaz o formulário quando o que está salvo muda. */}
      <Loaded query={plans}>
        {(data) => <Editor key={JSON.stringify(data.catalog)} data={data} />}
      </Loaded>
    </>
  );
}

function Editor({ data }: { data: AdminPlansDto }) {
  const [draft, setDraft] = useState(() => toDraft(data.catalog));
  const [review, setReview] = useState<{ catalog: PlanCatalogDto; changes: string[] }>();
  const [error, setError] = useState<string>();
  const plan = (id: PlanId, patch: Partial<Draft['plans'][PlanId]>) =>
    setDraft((old) => ({
      ...old,
      plans: { ...old.plans, [id]: { ...old.plans[id], ...patch } },
    }));
  const toggle = (id: PlanId, feature: Feature, on: boolean) =>
    plan(id, {
      features: FEATURES.filter((item) =>
        item === feature ? on : draft.plans[id].features.includes(item),
      ),
    });
  function open() {
    const parsed = planCatalogSchema.safeParse(toCatalog(draft));
    if (!parsed.success) {
      const issue = parsed.error.issues[0]!;
      const id = PLAN_IDS.find((item) => issue.path.includes(item));
      return setError(`${id ? `${PLANS[id].name}: ` : 'Prazos: '}${issue.message}`);
    }
    setError(undefined);
    setReview({ catalog: parsed.data, changes: changesOf(data.catalog, parsed.data) });
  }
  return (
    <div className="flex flex-col gap-3">
      <Board>
        <div className="grid gap-px lg:grid-cols-3">
          {PLAN_IDS.map((id) => (
            <Cell
              key={id}
              title={PLANS[id].name}
              aside={`${data.stores[id]} ${data.stores[id] === 1 ? 'loja' : 'lojas'}`}
            >
              <div className="flex flex-col gap-3">
                <Field label="Preço por mês (R$)" required>
                  <Input
                    inputMode="decimal"
                    value={draft.plans[id].price}
                    onChange={(event) => plan(id, { price: event.target.value })}
                  />
                </Field>
                <Field label="Pessoas" hint="Em branco, sem limite.">
                  <Input
                    inputMode="numeric"
                    value={draft.plans[id].people}
                    onChange={(event) => plan(id, { people: event.target.value })}
                  />
                </Field>
                <Field label="Pedidos por mês" hint="Em branco, sem limite.">
                  <Input
                    inputMode="numeric"
                    value={draft.plans[id].orders}
                    onChange={(event) => plan(id, { orders: event.target.value })}
                  />
                </Field>
                <fieldset className="border-t border-border pt-2">
                  <legend className="sr-only">O que o plano {PLANS[id].name} inclui</legend>
                  {FEATURES.map((feature) => (
                    <label
                      key={feature}
                      className="flex min-h-11 items-center justify-between gap-3 text-[13px] md:min-h-9"
                    >
                      {featureLabels[feature]}
                      <input
                        type="checkbox"
                        className="size-4 accent-[var(--accent)]"
                        checked={draft.plans[id].features.includes(feature)}
                        onChange={(event) => toggle(id, feature, event.target.checked)}
                      />
                    </label>
                  ))}
                </fieldset>
              </div>
            </Cell>
          ))}
        </div>
        <Cell title="Prazos">
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ['trialDays', 'Dias de teste grátis', 'O teste é do plano Profissional.'],
                ['graceDays', 'Dias de tolerância', 'No atraso e no limite de pedidos.'],
                ['annualMonths', 'Mensalidades no anual', '10 são 2 meses grátis.'],
              ] as const
            ).map(([key, label, hint]) => (
              <Field required key={key} label={label} hint={hint}>
                <Input
                  inputMode="numeric"
                  value={draft[key]}
                  onChange={(event) => setDraft((old) => ({ ...old, [key]: event.target.value }))}
                />
              </Field>
            ))}
          </div>
        </Cell>
        <Cell title="Mudanças anteriores">
          {data.history.length === 0 ? (
            <p className="text-[13px] text-text-muted">Nenhuma mudança até agora.</p>
          ) : (
            <ul className="divide-y divide-border text-[13px]">
              {data.history.map((row) => (
                <li key={row.id} className="py-2">
                  <p className="text-xs text-text-muted">
                    {new Date(row.occurredAt).toLocaleString('pt-BR')} ·{' '}
                    {row.actorEmail ?? 'conta apagada'}
                  </p>
                  {row.changes.map((change) => (
                    <p key={change}>{change}</p>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </Cell>
      </Board>
      <FormError message={error} />
      <div>
        <Button variant="primary" onClick={open}>
          Revisar mudanças
        </Button>
      </div>
      {review ? <Review {...review} onClose={() => setReview(undefined)} /> : null}
    </div>
  );
}

function Review({
  catalog,
  changes,
  onClose,
}: {
  catalog: PlanCatalogDto;
  changes: string[];
  onClose: () => void;
}) {
  const notify = useToast();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: () => adminApi.savePlans(catalog),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin'] });
      notify('Planos atualizados.');
      onClose();
    },
  });
  return (
    <Sheet
      open
      title="Revisar mudanças"
      description="Nada muda antes de confirmar."
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          disabled={changes.length === 0 || save.isPending}
          onClick={() => save.mutate()}
        >
          {save.isPending ? 'Salvando…' : 'Confirmar'}
        </Button>
      }
    >
      {changes.length === 0 ? (
        <p className="text-[13px] text-text-muted">Nenhuma mudança ainda.</p>
      ) : (
        <ul className="divide-y divide-border text-[13px]">
          {changes.map((change) => (
            <li key={change} className="py-2">
              {change}
            </li>
          ))}
        </ul>
      )}
      <FormError message={save.error?.message} />
    </Sheet>
  );
}
