'use client';

import { type SubscriptionDto, catalogFromDto } from '@ordely/contracts';
import {
  type BillingPeriod,
  type Feature,
  PLAN_IDS,
  type PlanId,
  monthlyEquivalent,
  pricePerPeriod,
} from '@ordely/domain';
import { useMutation } from '@tanstack/react-query';
import { Check, Minus } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { TabPanel } from '@/components/ui/tab-panel';
import { StageTabs } from '@/components/ui/stage-tabs';
import { StatusDot, type StatusTone } from '@/components/ui/status-indicator';
import { useToast } from '@/components/ui/toast';
import { Meter } from '@/features/dashboard/charts';
import { useSession } from '@/features/session/session-gate';
import { QueryState } from '@/features/settings/section';
import { SettingsLayout } from '@/features/settings/settings-layout';
import { downloadStoreData } from './api';
import { featureLabels } from './labels';
import { CancelSheet, SubscribeSheet } from './plan-sheets';
import { type Tone, planAction, reais, standing } from './standing';
import { useSubscription } from './use-subscription';

const dot: Record<Tone, StatusTone> = {
  ok: 'success',
  warning: 'warning',
  danger: 'danger',
  neutral: 'faint',
};

/** Uma folha dividida por filetes, como o painel (DESIGN §9). */
const annualLabel = (months: number) =>
  months >= 12
    ? 'Anual'
    : `Anual, ${12 - months === 1 ? '1 mês grátis' : `${12 - months} meses grátis`}`;

/** A assinatura da loja: situação, uso, os planos lado a lado e como a cobrança funciona. */
export function PlanScreen() {
  const subscription = useSubscription();
  const [period, setPeriod] = useState<BillingPeriod>('monthly');
  const [choice, setChoice] = useState<PlanId | null>(null);
  const [canceling, setCanceling] = useState(false);
  const { can } = useSession();
  const owner = can('organization.own');
  const data = subscription.data;
  return (
    <SettingsLayout>
      {data ? (
        <div className="flex flex-col gap-8 pb-8">
          <MyPlan data={data} owner={owner} onCancel={() => setCanceling(true)} />
          <section aria-labelledby="planos">
            <header className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="planos" className="text-[17px] font-semibold">
                  Planos
                </h2>
                <p className="text-[13px] text-text-muted">
                  Preço por loja, não por pessoa. A Ordely não cobra percentual sobre as vendas.
                </p>
              </div>
              <StageTabs
                label="Período de cobrança"
                value={period}
                onChange={setPeriod}
                tabs={[
                  { value: 'monthly', label: 'Mensal' },
                  { value: 'annual', label: annualLabel(data.catalog.annualMonths) },
                ]}
              />
            </header>
            <TabPanel index={period === 'annual' ? 1 : 0}>
              <Comparison
                data={data}
                period={period}
                owner={owner}
                onChoose={(plan) => setChoice(plan)}
              />
            </TabPanel>
            {owner ? null : (
              <p className="pt-3 text-[13px] text-text-muted">
                Só o Proprietário da loja assina, troca de plano ou cancela.
              </p>
            )}
          </section>
          <Billing trialDays={data.catalog.trialDays} />
          {owner ? <Export /> : null}
          {choice ? (
            <SubscribeSheet
              subscription={data}
              choice={{ plan: choice, period }}
              onClose={() => setChoice(null)}
            />
          ) : null}
          <CancelSheet subscription={data} open={canceling} onClose={() => setCanceling(false)} />
        </div>
      ) : (
        <QueryState error={subscription.error} onRetry={() => subscription.refetch()} />
      )}
    </SettingsLayout>
  );
}

function MyPlan({
  data,
  owner,
  onCancel,
}: {
  data: SubscriptionDto;
  owner: boolean;
  onCancel: () => void;
}) {
  const now = new Date();
  const state = standing(data, now);
  const cancelable =
    owner && (data.status === 'trialing' || data.status === 'active' || data.status === 'past_due');
  return (
    <section
      aria-label="Meu plano"
      className="glass grid gap-6 p-5 md:p-6 lg:grid-cols-[minmax(0,1.6fr)_1fr] lg:gap-10"
    >
      <div className="flex flex-col gap-3">
        <p className="text-[13px] text-text-muted">Meu plano</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h2 className="font-display text-[28px] font-semibold leading-9">
            {data.status === 'pilot' ? 'Gratuito' : data.planName}
          </h2>
          <span className="inline-flex items-center gap-1.5 text-[13px] font-medium">
            <StatusDot tone={dot[state.tone]} />
            {state.label}
          </span>
        </div>
        <p className="max-w-[62ch] text-[14px] leading-6">{state.detail}</p>
        {data.priceMonthlyMinor && data.status !== 'pilot' ? (
          <p className="text-[13px] text-text-muted">
            <span className="font-mono font-semibold text-text">
              {reais(data.priceMonthlyMinor)}
            </span>{' '}
            por mês, por loja
          </p>
        ) : null}
        {cancelable ? (
          <div className="pt-1">
            <Button variant="danger" size="sm" onClick={onCancel}>
              Cancelar assinatura
            </Button>
          </div>
        ) : null}
      </div>
      <dl className="grid grid-cols-2 items-start gap-5">
        <Usage
          label="Pessoas"
          used={data.usage.people + data.usage.pendingInvitations}
          max={data.limits.people}
          note={data.usage.pendingInvitations > 0 ? 'conta os convites pendentes' : undefined}
        />
        <Usage
          label="Pedidos neste mês"
          used={data.usage.ordersThisMonth}
          max={data.limits.ordersPerMonth}
        />
      </dl>
    </section>
  );
}

function Usage({
  label,
  used,
  max,
  note,
}: {
  label: string;
  used: number;
  max: number | null;
  note?: string | undefined;
}) {
  // No limite, aviso; acima dele, erro.
  const color =
    max === null || used < max
      ? 'var(--accent)'
      : used === max
        ? 'var(--warning)'
        : 'var(--danger)';
  return (
    <div>
      <dt className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="text-text-muted">{label}</span>
      </dt>
      <dd>
        <span className="mr-2 font-mono text-[20px] font-semibold leading-8">{used}</span>
        <span className="text-[13px] text-text-muted">
          {max === null ? 'sem limite' : `de ${max.toLocaleString('pt-BR')}`}
          {note ? ` · ${note}` : ''}
        </span>
        {max === null ? null : <Meter value={Math.min(used, max)} max={max} color={color} />}
      </dd>
    </div>
  );
}

const taglines: Record<PlanId, string> = {
  essential: 'Para quem vende sozinho e está começando.',
  professional: 'Para a loja que quer ver o lucro e cobrar por link.',
  team: 'Para a equipe que também recebe pedidos pelo site.',
};

const ALL_PLANS = 'Pedidos, compras, entregas, clientes, produtos, estoque e painel';
const FEATURE_ROWS: Feature[] = ['finance', 'paymentLink', 'accessProfiles', 'siteOrders'];

function Included({ yes, children }: { yes: boolean; children: ReactNode }) {
  return (
    <li className={`flex gap-2.5 text-[13px] ${yes ? '' : 'text-text-muted'}`}>
      {yes ? (
        <Check size={16} strokeWidth={2.5} aria-hidden className="mt-0.5 shrink-0 text-success" />
      ) : (
        <Minus size={16} aria-hidden className="mt-0.5 shrink-0" />
      )}
      <span>
        <span className="sr-only">{yes ? 'Inclui: ' : 'Não inclui: '}</span>
        {children}
      </span>
    </li>
  );
}

function Comparison({
  data,
  period,
  owner,
  onChoose,
}: {
  data: SubscriptionDto;
  period: BillingPeriod;
  owner: boolean;
  onChoose: (plan: PlanId) => void;
}) {
  const catalog = catalogFromDto(data.catalog);
  return (
    // Nome, preço, botão e itens ficam nas mesmas linhas nos três, seja qual for o texto.
    <div className="grid gap-4 md:grid-cols-3 md:grid-rows-[auto_auto_auto_1fr] md:gap-y-0">
      {PLAN_IDS.map((id) => {
        const plan = catalog.plans[id];
        const action = planAction(data, id);
        const featured = id === 'professional';
        const current = action === 'current';
        return (
          <article
            key={id}
            aria-label={`Plano ${plan.name}`}
            className={`glass lift flex flex-col gap-5 p-5 md:row-span-4 md:grid md:grid-rows-subgrid md:p-6 ${
              current ? 'border-accent!' : ''
            }`}
          >
            <header>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[17px] font-semibold">{plan.name}</h3>
                {current ? (
                  <span className="text-[12px] font-semibold text-accent-text">Seu plano</span>
                ) : featured ? (
                  <span className="text-[12px] text-text-muted">
                    Teste grátis de {catalog.trialDays} dias
                  </span>
                ) : null}
              </div>
              <p className="mt-1.5 text-[13px] text-text-muted">{taglines[id]}</p>
            </header>
            <div>
              <p className="flex items-baseline gap-2">
                <span className="font-display text-[32px] font-semibold leading-10">
                  {reais(monthlyEquivalent(plan, period, catalog.annualMonths))}
                </span>
                <span className="text-[13px] text-text-muted">por mês</span>
              </p>
              <p className="mt-1 text-[12px] text-text-muted">
                {period === 'annual'
                  ? `${reais(pricePerPeriod(plan, 'annual', catalog.annualMonths))} por ano, em vez de ${reais(plan.priceMonthlyMinor * 12n)}`
                  : 'cobrado todo mês, sem fidelidade'}
              </p>
            </div>
            {owner ? (
              current ? (
                <Button disabled>Plano atual</Button>
              ) : (
                <Button variant={featured ? 'primary' : 'secondary'} onClick={() => onChoose(id)}>
                  {action === 'change' ? `Mudar para ${plan.name}` : `Assinar ${plan.name}`}
                </Button>
              )
            ) : null}
            <ul className="flex flex-col gap-2.5">
              <Included yes>
                {plan.people === 1 ? '1 pessoa' : `Até ${plan.people} pessoas`}
              </Included>
              <Included yes>
                {plan.ordersPerMonth === null
                  ? 'Pedidos sem limite'
                  : `${plan.ordersPerMonth.toLocaleString('pt-BR')} pedidos por mês`}
              </Included>
              <Included yes>{ALL_PLANS}</Included>
              {FEATURE_ROWS.map((feature) => (
                <Included key={feature} yes={plan.features.includes(feature)}>
                  {featureLabels[feature]}
                </Included>
              ))}
            </ul>
          </article>
        );
      })}
    </div>
  );
}

const questions = (trialDays: number): [string, string][] => [
  [
    'Onde eu pago?',
    'Na página do Mercado Pago, com cartão de crédito. O cartão é digitado e guardado lá: a Ordely não recebe nem armazena os dados dele.',
  ],
  [
    'Quando a cobrança acontece?',
    `Quem assina pela primeira vez tem ${trialDays} dias de teste. A primeira cobrança sai no fim do teste, com aviso por e-mail antes. Depois, a cada mês ou a cada ano.`,
  ],
  [
    'Posso trocar ou cancelar?',
    'Quando quiser, nesta tela, sem multa e sem fidelidade. Ao cancelar, a loja segue completa até o fim do período já pago.',
  ],
  [
    'E se o pagamento falhar?',
    'A loja continua funcionando por 7 dias. Depois fica só para consulta até o pagamento passar. Nada é apagado.',
  ],
  [
    'A Ordely fica com parte das minhas vendas?',
    'Não. Você paga só o plano. As tarifas da sua maquininha ou do seu link de pagamento continuam as do provedor que você usa.',
  ],
  [
    'Meus dados são meus?',
    'Sim. O Proprietário exporta tudo o que a loja registrou a qualquer momento, inclusive com a assinatura vencida.',
  ],
];

function Billing({ trialDays }: { trialDays: number }) {
  return (
    <section aria-labelledby="cobranca" className="glass p-5 md:p-6">
      <h2 id="cobranca" className="mb-3 text-[17px] font-semibold">
        Como funciona a cobrança
      </h2>
      <dl className="grid gap-x-10 gap-y-5 md:grid-cols-2">
        {questions(trialDays).map(([question, answer]) => (
          <div key={question}>
            <dt className="text-[14px] font-semibold">{question}</dt>
            <dd className="pt-1 text-[13px] leading-5 text-text-muted">{answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Export() {
  const notify = useToast();
  const exporting = useMutation({
    mutationFn: downloadStoreData,
    onSuccess: () => notify('Arquivo gerado.'),
    onError: (error) => notify(error.message, 'error'),
  });
  return (
    <section
      aria-labelledby="exportar"
      className="glass flex flex-wrap items-center justify-between gap-4 p-5 md:p-6"
    >
      <div className="max-w-[60ch]">
        <h2 id="exportar" className="text-[14px] font-semibold">
          Exportar meus dados
        </h2>
        <p className="text-[13px] text-text-muted">
          Um arquivo com tudo o que a loja registrou, sem as fotos. Funciona também com a assinatura
          vencida.
        </p>
      </div>
      <Button disabled={exporting.isPending} onClick={() => exporting.mutate()}>
        Exportar meus dados
      </Button>
    </section>
  );
}
