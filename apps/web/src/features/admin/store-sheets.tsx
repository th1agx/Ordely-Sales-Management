'use client';

import type { AdminContactInput, AdminStoreDto } from '@ordely/contracts';
import { PLANS, PLAN_IDS, type PlanId, SUBSCRIPTION_STATUSES } from '@ordely/domain';
import type { SubscriptionStatus } from '@ordely/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Button, buttonClass } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { statusLabels } from '@/features/plans/labels';
import { ApiError } from '@/lib/api';
import { formatDate, formatShortDate } from '@/lib/format';
import { adminApi } from './api';
import { DayChart, Loaded } from './parts';
import { contactUrl, internationalPhone, messageFor } from './signals';

const planOptions = PLAN_IDS.map((id) => ({ value: id, label: PLANS[id].name }));
const statusOptions = SUBSCRIPTION_STATUSES.map((id) => ({ value: id, label: statusLabels[id] }));
const roles: Record<string, string> = {
  owner: 'Proprietário',
  manager: 'Gerente',
  seller: 'Vendedor',
  buyer: 'Comprador',
};
export const roleLabel = (role: string) => roles[role] ?? role;
export const when = (iso: string | null) => (iso ? formatDate(new Date(iso), new Date()) : 'nunca');
const planName = (id: string) => PLANS[id as PlanId]?.name ?? id;
const statusName = (id: string) => statusLabels[id as SubscriptionStatus] ?? id;

export type Contact = {
  store: AdminStoreDto;
  channel: AdminContactInput['channel'];
  reason: AdminContactInput['reason'];
};

/** Os dois botões de falar com a loja. */
export function ContactButtons({
  store,
  reason,
  onContact,
}: {
  store: AdminStoreDto;
  reason: AdminContactInput['reason'];
  onContact: (contact: Contact) => void;
}) {
  const phone = internationalPhone(store.phone);
  return (
    <span className="inline-flex gap-1.5">
      <Button
        size="sm"
        disabled={!store.ownerEmail}
        aria-label={`E-mail para ${store.name}`}
        onClick={() => onContact({ store, reason, channel: 'email' })}
      >
        E-mail
      </Button>
      <Button
        size="sm"
        disabled={!phone}
        title={phone ? undefined : 'A loja não cadastrou telefone'}
        aria-label={`WhatsApp para ${store.name}`}
        onClick={() => onContact({ store, reason, channel: 'whatsapp' })}
      >
        WhatsApp
      </Button>
    </span>
  );
}

/** A mensagem pronta, editável; quem envia é quem administra, do próprio aparelho. */
export function ContactSheet({ contact, onClose }: { contact: Contact; onClose: () => void }) {
  const { store, channel, reason } = contact;
  const suggestion = messageFor(reason, store.ownerName);
  const [subject, setSubject] = useState(suggestion.subject);
  const [text, setText] = useState(suggestion.text);
  const notify = useToast();
  const record = useMutation({
    mutationFn: () => adminApi.contact(store.organizationId, { channel, reason }),
    onError: () => notify('O contato foi aberto, mas não ficou registrado.', 'error'),
  });
  const phone = internationalPhone(store.phone);
  const href =
    channel === 'email'
      ? contactUrl.email(store.ownerEmail ?? '', subject, text)
      : contactUrl.whatsapp(phone ?? '', text);
  return (
    <Sheet
      open
      title={channel === 'email' ? 'Escrever e-mail' : 'Escrever no WhatsApp'}
      description={`${store.name} · ${channel === 'email' ? store.ownerEmail : store.phone}`}
      onClose={onClose}
      footer={
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass('primary', 'md')}
          onClick={() => {
            record.mutate();
            onClose();
          }}
        >
          {channel === 'email' ? 'Abrir no e-mail' : 'Abrir no WhatsApp'}
        </a>
      }
    >
      <div className="flex flex-col gap-4">
        {channel === 'email' ? (
          <Field label="Assunto">
            <Input value={subject} onChange={(event) => setSubject(event.target.value)} />
          </Field>
        ) : null}
        <Field label="Mensagem" hint="Abre pronta no seu aparelho. O contato fica na auditoria.">
          <Textarea rows={8} value={text} onChange={(event) => setText(event.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

const dayOf = (iso: string | null) => (iso ? iso.slice(0, 10) : '');
const instantOf = (day: string) => (day ? `${day}T12:00:00.000Z` : null);

/** A ficha da loja: uso, pessoas, histórico e a edição da assinatura. */
export function StoreSheet({ store, onClose }: { store: AdminStoreDto; onClose: () => void }) {
  const [editing, setEditing] = useState(false);
  const detail = useQuery({
    queryKey: ['admin', 'store', store.organizationId],
    queryFn: () => adminApi.store(store.organizationId),
  });
  if (editing) return <EditSubscription store={store} onClose={onClose} />;
  const facts = [
    ['Assinatura', `${PLANS[store.plan].name} · ${statusLabels[store.status]}`],
    ['Criada em', formatShortDate(new Date(store.createdAt))],
    ['Último acesso', when(store.lastSeenAt)],
    ['Último pedido', when(store.lastOrderAt)],
    ['Pedidos', `${store.ordersTotal} no total, ${store.orders30} em 30 dias`],
    ['Produtos', String(store.products)],
    ['Listas de compras', String(store.purchaseLists)],
  ];
  const weeks = store.weekly.map((_, i) => (i === 11 ? 'agora' : `-${11 - i} sem`));
  return (
    <Sheet
      open
      title={store.name}
      description={store.ownerEmail ?? 'Sem proprietário'}
      onClose={onClose}
      footer={<Button onClick={() => setEditing(true)}>Mudar plano ou situação</Button>}
    >
      <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13px]">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-text-muted">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mb-2 mt-5 text-[13px] font-semibold">Pedidos por semana</h3>
      <DayChart
        days={weeks}
        labels={weeks}
        values={store.weekly}
        unit="pedidos"
        bars
        height={140}
      />
      <Loaded query={detail}>
        {(data) => (
          <>
            <h3 className="mb-1 mt-5 text-[13px] font-semibold">Pessoas</h3>
            <ul className="divide-y divide-border text-[13px]">
              {data.members.map((member) => (
                <li key={member.email} className="flex justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate">{member.name}</span>
                    <span className="block truncate text-xs text-text-muted">{member.email}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-text-muted">
                    {roleLabel(member.role)}
                    <span className="block">acesso: {when(member.lastSeenAt)}</span>
                  </span>
                </li>
              ))}
            </ul>
            <h3 className="mb-1 mt-5 text-[13px] font-semibold">Histórico da assinatura</h3>
            {data.history.length === 0 ? (
              <p className="text-[13px] text-text-muted">
                Sem mudanças desde que o registro começou.
              </p>
            ) : (
              <ul className="text-[13px]">
                {data.history.map((event) => (
                  <li key={event.occurredAt} className="flex gap-3 py-1">
                    <span className="w-14 shrink-0 text-text-muted">
                      {formatShortDate(new Date(event.occurredAt))}
                    </span>
                    {planName(event.toPlan)} · {statusName(event.toStatus)}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Loaded>
    </Sheet>
  );
}

function EditSubscription({ store, onClose }: { store: AdminStoreDto; onClose: () => void }) {
  const notify = useToast();
  const queryClient = useQueryClient();
  const [plan, setPlan] = useState<PlanId>(store.plan);
  const [status, setStatus] = useState<SubscriptionStatus>(store.status);
  const [trialEndsAt, setTrialEndsAt] = useState(dayOf(store.trialEndsAt));
  const [pastDueSince, setPastDueSince] = useState(dayOf(store.pastDueSince));
  const [periodEndsAt, setPeriodEndsAt] = useState(dayOf(store.periodEndsAt));
  const save = useMutation({
    mutationFn: () =>
      adminApi.update(store.organizationId, {
        plan,
        status,
        ...(status === 'trialing' && trialEndsAt ? { trialEndsAt: instantOf(trialEndsAt) } : {}),
        ...(status === 'past_due' && pastDueSince ? { pastDueSince: instantOf(pastDueSince) } : {}),
        ...((status === 'active' || status === 'canceled') && periodEndsAt
          ? { periodEndsAt: instantOf(periodEndsAt) }
          : {}),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin'] });
      notify('Assinatura atualizada.');
      onClose();
    },
  });
  const message =
    save.error instanceof ApiError
      ? (save.error.fields[0]?.message ?? save.error.message)
      : save.error?.message;
  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }
  return (
    <Sheet
      open
      title="Assinatura"
      description={store.name}
      onClose={onClose}
      footer={
        <Button type="submit" form="admin-subscription" variant="primary" disabled={save.isPending}>
          {save.isPending ? 'Salvando…' : 'Salvar'}
        </Button>
      }
    >
      <form id="admin-subscription" noValidate className="flex flex-col gap-4" onSubmit={submit}>
        <Select
          showLabel
          label="Plano"
          required
          value={plan}
          options={planOptions}
          onChange={setPlan}
        />
        <Select
          showLabel
          label="Situação"
          required
          value={status}
          options={statusOptions}
          onChange={setStatus}
        />
        {status === 'trialing' ? (
          <Field label="Fim do teste" hint="Em branco, são 14 dias a partir de hoje.">
            <Input
              type="date"
              value={trialEndsAt}
              onChange={(event) => setTrialEndsAt(event.target.value)}
            />
          </Field>
        ) : null}
        {status === 'past_due' ? (
          <Field label="Atrasado desde" hint="Sete dias depois, a loja passa a só poder ser lida.">
            <Input
              type="date"
              value={pastDueSince}
              onChange={(event) => setPastDueSince(event.target.value)}
            />
          </Field>
        ) : null}
        {status === 'active' || status === 'canceled' ? (
          <Field label="Fim do período pago">
            <Input
              type="date"
              value={periodEndsAt}
              onChange={(event) => setPeriodEndsAt(event.target.value)}
            />
          </Field>
        ) : null}
        <p className="text-[13px] text-text-muted">
          A mudança vale na hora e fica registrada no histórico da loja. Gratuito é tudo liberado,
          sem cobrança.
        </p>
        <FormError message={message} />
      </form>
    </Sheet>
  );
}
