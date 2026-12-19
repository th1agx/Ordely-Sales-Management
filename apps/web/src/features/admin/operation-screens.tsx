'use client';

import type { AdminAuditDto, AdminFinanceDto } from '@ordely/contracts';
import { money } from '@ordely/domain';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Field, Input, SearchField } from '@/components/ui/field';
import { MoneyInput } from '@/components/ui/money-input';
import { Pagination, useClientPages } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { ApiError } from '@/lib/api';
import { formatMoney, formatShortDate, normalizeForSearch } from '@/lib/format';
import { adminApi, useAudit, useFinance, useTechnical } from './api';
import {
  Board,
  ListBoard,
  Cell,
  DayChart,
  Dot,
  Figure,
  Loaded,
  PeriodPicker,
  versus,
} from './parts';

const brl = (minor: bigint) => formatMoney(money(minor, 'BRL'));
const MONTHS = 'jan fev mar abr mai jun jul ago set out nov dez'.split(' ');
const monthLabel = (month: string) => MONTHS[Number(month.slice(5, 7)) - 1] ?? month;

export function FinanceScreen() {
  const finance = useFinance();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHeader
        title="Financeiro"
        description="O caixa da Ordely, pelo que você lança. A cobrança automática ainda não existe."
        actions={
          <Button variant="primary" onClick={() => setAdding(true)}>
            Lançar
          </Button>
        }
      />
      <Loaded query={finance}>{(data) => <Cash data={data} />}</Loaded>
      {adding ? <NewEntry onClose={() => setAdding(false)} /> : null}
    </>
  );
}

function Cash({ data }: { data: AdminFinanceDto }) {
  const notify = useToast();
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: adminApi.removeEntry,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'finance'] }),
    onError: () => notify('Não foi possível apagar. Tente novamente.', 'error'),
  });
  const current = data.months.at(-1)!;
  const income = BigInt(current.incomeMinor);
  const cost = BigInt(current.costMinor);
  const profit = income - cost;
  const labels = data.months.map((month) => monthLabel(month.month));
  // O gráfico conta em reais inteiros.
  const reais = (key: 'incomeMinor' | 'costMinor') =>
    data.months.map((month) => Math.round(Number(month[key]) / 100));
  return (
    <Board>
      <div className="grid gap-px sm:grid-cols-3">
        <Figure
          label="Lucro do mês"
          value={brl(profit)}
          note={profit < 0n ? 'Saiu mais do que entrou' : 'Entradas menos custos'}
          {...(profit < 0n ? { tone: 'danger' as const } : {})}
        />
        <Figure label="Entrou no mês" value={brl(income)} />
        <Figure label="Custos do mês" value={brl(cost)} />
      </div>
      <div className="grid gap-px lg:grid-cols-2">
        <Cell title="Entradas por mês" aside="R$, 12 meses">
          <DayChart days={labels} labels={labels} values={reais('incomeMinor')} unit="reais" bars />
        </Cell>
        <Cell title="Custos por mês" aside="R$, 12 meses">
          <DayChart
            days={labels}
            labels={labels}
            values={reais('costMinor')}
            unit="reais"
            color="var(--chart-3)"
            bars
          />
        </Cell>
      </div>
      <Cell title="Lançamentos">
        {data.entries.length === 0 ? (
          <p className="text-[13px] text-text-muted">
            Nada lançado ainda. Comece pelos custos: hospedagem, banco de dados e domínio.
          </p>
        ) : (
          <ul className="divide-y divide-border text-[13px]">
            {data.entries.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="w-14 text-text-muted">
                  {formatShortDate(new Date(`${entry.occurredOn}T12:00:00Z`))}
                </span>
                <span className="min-w-0 flex-1 truncate">{entry.description}</span>
                <Dot tone={entry.kind === 'income' ? 'success' : 'warning'}>
                  {entry.kind === 'income' ? 'Entrada' : 'Custo'}
                </Dot>
                <span className="w-28 text-right font-mono">{brl(BigInt(entry.amountMinor))}</span>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={remove.isPending}
                  aria-label={`Apagar ${entry.description}`}
                  onClick={() => {
                    if (window.confirm(`Apagar o lançamento "${entry.description}"?`)) {
                      remove.mutate(entry.id);
                    }
                  }}
                >
                  Apagar
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Cell>
    </Board>
  );
}

const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

function NewEntry({ onClose }: { onClose: () => void }) {
  const notify = useToast();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<'cost' | 'income'>('cost');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState(0n);
  const [occurredOn, setOccurredOn] = useState(today);
  const save = useMutation({
    mutationFn: () =>
      adminApi.addEntry({ kind, description, amountMinor: amount.toString(), occurredOn }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'finance'] });
      notify('Lançamento salvo.');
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
      title="Novo lançamento"
      onClose={onClose}
      footer={
        <Button type="submit" form="admin-entry" variant="primary" disabled={save.isPending}>
          {save.isPending ? 'Salvando…' : 'Salvar'}
        </Button>
      }
    >
      <form id="admin-entry" noValidate className="flex flex-col gap-4" onSubmit={submit}>
        <Select
          showLabel
          label="Tipo"
          required
          value={kind}
          options={[
            { value: 'cost', label: 'Custo' },
            { value: 'income', label: 'Entrada' },
          ]}
          onChange={setKind}
        />
        <Field label="Descrição" required>
          <Input
            value={description}
            maxLength={120}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <Field label="Valor" required>
          <MoneyInput label="Valor" currency="BRL" value={amount} onChange={setAmount} />
        </Field>
        <Field label="Data" required>
          <Input
            type="date"
            value={occurredOn}
            onChange={(event) => setOccurredOn(event.target.value)}
          />
        </Field>
        <FormError message={message} />
      </form>
    </Sheet>
  );
}

const megabytes = (bytes: number) =>
  `${(bytes / 1_048_576).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
const seconds = (ms: number | null) =>
  ms === null ? '—' : ms >= 5000 ? 'mais de 3 s' : `até ${ms.toLocaleString('pt-BR')} ms`;

export function TechnicalScreen() {
  const [days, setDays] = useState(30);
  const technical = useTechnical(days);
  return (
    <>
      <PageHeader title="Técnico" actions={<PeriodPicker value={days} onChange={setDays} />} />
      <Loaded query={technical}>
        {(data) => {
          const recent = data.series.slice(data.series.length / 2);
          const dates = recent.map((row) => row.day);
          return (
            <Board>
              <div className="grid gap-px sm:grid-cols-2 xl:grid-cols-4">
                <Figure
                  label="Requisições"
                  value={data.requests.current.toLocaleString('pt-BR')}
                  note={versus(data.requests).note}
                />
                <Figure label="Metade responde em" value={seconds(data.p50Ms)} />
                <Figure label="95% respondem em" value={seconds(data.p95Ms)} />
                <Figure label="Tamanho do banco" value={megabytes(data.databaseBytes)} />
              </div>
              <div className="grid gap-px lg:grid-cols-2">
                <Cell title="Requisições por dia">
                  <DayChart
                    days={dates}
                    values={recent.map((row) => row.requests)}
                    unit="requisições"
                  />
                </Cell>
                <Cell title="Erros do servidor por dia">
                  <DayChart
                    days={dates}
                    values={recent.map((row) => row.errors)}
                    unit="erros"
                    color="var(--danger)"
                    bars
                  />
                </Cell>
              </div>
              <Cell title="Rotas">
                {data.routes.length === 0 ? (
                  <p className="text-[13px] text-text-muted">Nenhuma requisição no período.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[13px]">
                      <thead>
                        <tr className="border-b border-border text-left text-xs text-text-muted">
                          <th scope="col" className="py-2 font-medium">
                            Rota
                          </th>
                          {['Requisições', 'Média', '95%', 'Erros 4xx', 'Erros 5xx'].map((name) => (
                            <th key={name} scope="col" className="py-2 pl-3 text-right font-medium">
                              {name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {data.routes.slice(0, 30).map((route) => (
                          <tr key={`${route.method} ${route.route}`}>
                            <td className="py-2">
                              <span className="text-text-muted">{route.method}</span> {route.route}
                            </td>
                            {[
                              route.requests.toLocaleString('pt-BR'),
                              `${route.averageMs} ms`,
                              seconds(route.p95Ms),
                              route.errors4xx,
                              route.errors5xx,
                            ].map((value, index) => (
                              <td
                                key={index}
                                className={`whitespace-nowrap py-2 pl-3 text-right font-mono ${index === 4 && route.errors5xx ? 'text-danger' : ''}`}
                              >
                                {value}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Cell>
            </Board>
          );
        }}
      </Loaded>
    </>
  );
}

const consulted: Record<string, string> = {
  session: 'a sessão',
  overview: 'a visão geral',
  organizations: 'as lojas',
  'organizations/:organizationId': 'a ficha da loja',
  users: 'os usuários',
  technical: 'os dados técnicos',
  audit: 'a auditoria',
  finance: 'o financeiro',
  subscriptions: 'as assinaturas',
};
const actions: Record<string, string> = {
  'subscription.changed': 'Mudou a assinatura',
  'store.contacted': 'Falou com a loja',
  'entry.added': 'Lançou no financeiro',
  'entry.removed': 'Apagou um lançamento',
};

function describe(action: string) {
  const path = /^GET \/?api\/v1\/admin\/(.*)$/.exec(action)?.[1];
  return path === undefined ? (actions[action] ?? action) : `Consultou ${consulted[path] ?? path}`;
}

export function AuditScreen() {
  const audit = useAudit();
  return (
    <>
      <PageHeader title="Auditoria" description="Os 300 registros mais recentes do console." />
      <Loaded query={audit}>{(list) => <Trail list={list} />}</Loaded>
    </>
  );
}

function Trail({ list }: { list: AdminAuditDto }) {
  const [query, setQuery] = useState('');
  const [only, setOnly] = useState<'changes' | 'all'>('changes');
  const found = list.filter(
    (row) =>
      (only === 'all' || !row.action.startsWith('GET ')) &&
      normalizeForSearch(
        `${describe(row.action)} ${row.storeName ?? ''} ${row.actorEmail ?? ''}`,
      ).includes(normalizeForSearch(query)),
  );
  const pages = useClientPages(found, 30, `${query}|${only}`);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <SearchField
          label="Buscar ação, loja ou pessoa"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Select
          label="O que mostrar"
          className="w-56!"
          value={only}
          options={[
            { value: 'changes', label: 'Só ações e mudanças' },
            { value: 'all', label: 'Tudo, com as consultas' },
          ]}
          onChange={setOnly}
        />
      </div>
      {found.length === 0 ? (
        <EmptyState>Nenhum registro.</EmptyState>
      ) : (
        <>
          <ListBoard>
            <ul className="divide-y divide-border px-4 text-[13px]">
              {pages.visible.map((row) => (
                <li key={row.id} className="flex flex-wrap gap-x-4 gap-y-1 py-2.5">
                  <span className="w-24 text-text-muted">
                    {new Date(row.occurredAt).toLocaleString('pt-BR', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  <span className="font-semibold">{describe(row.action)}</span>
                  <span>{row.storeName}</span>
                  <span className="ml-auto text-text-muted">
                    {row.actorEmail ?? 'conta apagada'}
                  </span>
                  {row.detail ? (
                    <span className="basis-full break-all text-xs text-text-muted">
                      {row.detail}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </ListBoard>
          <Pagination label="registros" {...pages.pagination} />
        </>
      )}
    </div>
  );
}
