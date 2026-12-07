'use client';

import type { AdminStoreDto, AdminUserDto } from '@ordely/contracts';
import { PLANS, PLAN_IDS, SUBSCRIPTION_STATUSES } from '@ordely/domain';
import { type ReactNode, useState } from 'react';
import { EmptyState, PageHeader } from '@/components/page-header';
import { SearchField } from '@/components/ui/field';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { Pagination, useClientPages } from '@/components/ui/pagination';
import { RecordList } from '@/components/ui/record-list';
import { Select } from '@/components/ui/select';
import { Donut, SERIES, Sparkline } from '@/features/dashboard/charts';
import { statusLabels } from '@/features/plans/labels';
import { formatShortDate, normalizeForSearch } from '@/lib/format';
import { useStores, useUsers } from './api';
import { Board, Cell, Dot, Figure, ListBoard, Loaded, Ranking } from './parts';
import {
  type Health,
  daysSince,
  daysUntil,
  health,
  healthLabels,
  riskOf,
  trialChance,
} from './signals';
import {
  type Contact,
  ContactButtons,
  ContactSheet,
  StoreSheet,
  roleLabel,
  when,
} from './store-sheets';

const SIZE = 25;
const matches = (text: string, query: string) =>
  normalizeForSearch(text).includes(normalizeForSearch(query));

const SORTS = [
  { value: 'orders', label: 'Mais pedidos' },
  { value: 'seen', label: 'Acesso mais recente' },
  { value: 'created', label: 'Mais novas' },
  { value: 'name', label: 'Nome' },
] as const;
type Sort = (typeof SORTS)[number]['value'];

const order: Record<Sort, (a: AdminStoreDto, b: AdminStoreDto) => number> = {
  orders: (a, b) => b.orders30 - a.orders30,
  seen: (a, b) => (b.lastSeenAt ?? '').localeCompare(a.lastSeenAt ?? ''),
  created: (a, b) => b.createdAt.localeCompare(a.createdAt),
  name: (a, b) => a.name.localeCompare(b.name, 'pt-BR'),
};

export function StoresScreen() {
  const stores = useStores();
  return (
    <>
      <PageHeader title="Lojas" />
      <Loaded query={stores}>{(list) => <StoreTable list={list} />}</Loaded>
    </>
  );
}

function StoreTable({ list }: { list: AdminStoreDto[] }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Health | 'all'>('all');
  const [sort, setSort] = useState<Sort>('orders');
  const [openId, setOpenId] = useState<string>();
  const now = new Date();
  const found = list.filter((store) =>
    matches(`${store.name} ${store.ownerName ?? ''} ${store.ownerEmail ?? ''}`, query),
  );
  const shown = found
    .filter((store) => filter === 'all' || health(store, now) === filter)
    .sort(order[sort])
    .map((store) => ({ ...store, id: store.organizationId }));
  const pages = useClientPages(shown, SIZE, `${query}|${filter}|${sort}`);
  const open = list.find((store) => store.organizationId === openId);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <SearchField
          label="Buscar loja, pessoa ou e-mail"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Select
          label="Ordenar por"
          className="w-52!"
          value={sort}
          options={SORTS}
          onChange={setSort}
        />
      </div>
      <FilterTabs
        label="Uso"
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: 'Todas', count: found.length },
          ...(['active', 'idle', 'new'] as const).map((value) => ({
            value,
            label: healthLabels[value][0],
            count: found.filter((store) => health(store, now) === value).length,
          })),
        ]}
      />
      {shown.length === 0 ? (
        <EmptyState>Nenhuma loja com esses filtros.</EmptyState>
      ) : (
        <>
          <ListBoard>
            <RecordList
              label="Lojas"
              rows={pages.visible}
              onOpen={(store) => setOpenId(store.organizationId)}
              columns={[
                {
                  header: 'Loja',
                  cell: (store) => (
                    <>
                      <span className="block truncate">{store.name}</span>
                      <span className="block truncate text-xs font-normal text-text-muted">
                        {store.ownerEmail}
                      </span>
                    </>
                  ),
                },
                {
                  header: 'Uso',
                  cell: (store) => {
                    const [label, tone] = healthLabels[health(store, now)];
                    return <Dot tone={tone}>{label}</Dot>;
                  },
                },
                {
                  header: 'Assinatura',
                  cell: (store) => (
                    <>
                      <span className="block truncate">{PLANS[store.plan].name}</span>
                      <span className="block truncate text-xs text-text-muted">
                        {statusLabels[store.status]}
                      </span>
                    </>
                  ),
                },
                {
                  header: '12 semanas',
                  cell: (store) => <Sparkline values={store.weekly} color="var(--chart-1)" />,
                },
                { header: 'Pessoas', numeric: true, cell: (store) => store.people },
                { header: 'Pedidos em 30 dias', numeric: true, cell: (store) => store.orders30 },
                { header: 'Último acesso', numeric: true, cell: (store) => when(store.lastSeenAt) },
              ]}
              summary={(store) => ({
                title: store.name,
                value: `${store.orders30} pedidos`,
                meta: `${healthLabels[health(store, now)][0]} · ${statusLabels[store.status]} · ${store.ownerEmail ?? ''}`,
              })}
            />
          </ListBoard>
          <Pagination label="lojas" {...pages.pagination} />
        </>
      )}
      {open ? <StoreSheet store={open} onClose={() => setOpenId(undefined)} /> : null}
    </div>
  );
}

export function UsersScreen() {
  const users = useUsers();
  return (
    <>
      <PageHeader title="Usuários" />
      <Loaded query={users}>{(list) => <UserTable list={list} />}</Loaded>
    </>
  );
}

function UserTable({ list }: { list: AdminUserDto[] }) {
  const [query, setQuery] = useState('');
  const now = new Date();
  const seenWithin = (days: number) =>
    list.filter((user) => (daysSince(user.lastSeenAt, now) ?? Infinity) < days).length;
  const found = list.filter((user) => matches(`${user.name} ${user.email}`, query));
  const pages = useClientPages(found, SIZE, query);
  return (
    <div className="flex flex-col gap-4">
      <Board>
        <div className="grid gap-px sm:grid-cols-2 xl:grid-cols-4">
          <Figure label="Cadastrados" value={list.length} />
          <Figure label="Ativos hoje" value={seenWithin(1)} note="nas últimas 24 horas" />
          <Figure label="Ativos no mês" value={seenWithin(30)} note="nos últimos 30 dias" />
          <Figure
            label="E-mail por verificar"
            value={list.filter((user) => !user.emailVerified).length}
          />
        </div>
      </Board>
      <SearchField
        label="Buscar pessoa ou e-mail"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {found.length === 0 ? (
        <EmptyState>Ninguém com esse nome ou e-mail.</EmptyState>
      ) : (
        <>
          <ListBoard>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <caption className="sr-only">Usuários</caption>
                <thead>
                  <tr className="border-b border-border text-xs text-text-muted">
                    {['Pessoa', 'Loja', 'E-mail', 'Entra com', 'Cadastro', 'Último acesso'].map(
                      (header) => (
                        <th key={header} scope="col" className="px-3 py-2.5 font-medium">
                          {header}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {pages.visible.map((user) => (
                    <tr key={user.id}>
                      <td className="px-3 py-2">
                        <span className="block font-medium">{user.name}</span>
                        <span className="block text-xs text-text-muted">{user.email}</span>
                      </td>
                      <td className="px-3">
                        {user.stores.map((s) => `${s.name} (${roleLabel(s.role)})`).join(', ') ||
                          '—'}
                      </td>
                      <td className="px-3">
                        <Dot tone={user.emailVerified ? 'success' : 'warning'}>
                          {user.emailVerified ? 'Verificado' : 'Por verificar'}
                        </Dot>
                      </td>
                      <td className="whitespace-nowrap px-3">
                        {[user.google ? 'Google' : 'Senha', user.twoFactor ? '2FA' : null]
                          .filter(Boolean)
                          .join(' + ')}
                      </td>
                      <td className="whitespace-nowrap px-3">
                        {formatShortDate(new Date(user.createdAt))}
                      </td>
                      <td className="whitespace-nowrap px-3">{when(user.lastSeenAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ListBoard>
          <Pagination label="usuários" {...pages.pagination} />
        </>
      )}
    </div>
  );
}

/** Testes grátis e lojas em risco: a mesma lista, com o contato ao lado. */
function ContactList({
  label,
  rows,
  empty,
}: {
  label: string;
  rows: { store: AdminStoreDto; reason: Contact['reason']; facts: ReactNode }[];
  empty: string;
}) {
  const [contact, setContact] = useState<Contact>();
  const [open, setOpen] = useState<AdminStoreDto>();
  return (
    <>
      {rows.length === 0 ? (
        <p className="text-[13px] text-text-muted">{empty}</p>
      ) : (
        <ul aria-label={label} className="divide-y divide-border">
          {rows.map(({ store, reason, facts }) => (
            <li key={store.organizationId} className="flex flex-wrap items-center gap-3 py-2.5">
              <button
                type="button"
                onClick={() => setOpen(store)}
                className="min-w-0 flex-1 basis-48 text-left"
              >
                <span className="block truncate font-semibold">{store.name}</span>
                <span className="block truncate text-xs text-text-muted">
                  {store.ownerName} · {store.ownerEmail}
                </span>
              </button>
              {facts}
              <ContactButtons store={store} reason={reason} onContact={setContact} />
            </li>
          ))}
        </ul>
      )}
      {contact ? <ContactSheet contact={contact} onClose={() => setContact(undefined)} /> : null}
      {open ? <StoreSheet store={open} onClose={() => setOpen(undefined)} /> : null}
    </>
  );
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <span className="w-40 text-[13px]">
    <span className="block text-xs text-text-muted">{label}</span>
    {children}
  </span>
);

export function TrialsScreen() {
  const stores = useStores();
  return (
    <>
      <PageHeader title="Testes grátis" />
      <Loaded query={stores}>{(list) => <Trials list={list} />}</Loaded>
    </>
  );
}

function Trials({ list }: { list: AdminStoreDto[] }) {
  const now = new Date();
  const trials = list
    .filter((store) => store.status === 'trialing')
    .sort((a, b) => (a.trialEndsAt ?? '').localeCompare(b.trialEndsAt ?? ''));
  return (
    <Board>
      <div className="grid gap-px sm:grid-cols-3">
        <Figure label="Em teste agora" value={trials.length} />
        <Figure
          label="Vencem em 7 dias"
          value={trials.filter((s) => (daysUntil(s.trialEndsAt, now) ?? 99) <= 7).length}
          note="Hora de falar com essas lojas"
        />
        <Figure
          label="Com chance alta"
          value={trials.filter((s) => trialChance(s, now).label === 'Alta').length}
        />
      </div>
      <Cell title="Quem está em teste">
        <ContactList
          label="Lojas em teste"
          empty="Nenhuma loja em período de teste."
          rows={trials.map((store) => {
            const chance = trialChance(store, now);
            const left = daysUntil(store.trialEndsAt, now);
            return {
              store,
              reason: 'trial',
              facts: (
                <>
                  <Fact label="Acaba em">
                    {left === 0 ? 'já acabou' : left === 1 ? '1 dia' : `${left} dias`}
                  </Fact>
                  <Fact label="Pedidos">{store.ordersTotal}</Fact>
                  <Fact label="Chance de assinar">
                    <Dot tone={chance.tone}>{chance.label}</Dot>
                    <span className="block text-xs text-text-muted">{chance.signal}</span>
                  </Fact>
                </>
              ),
            };
          })}
        />
      </Cell>
      <Cell title="Como a chance é calculada">
        <p className="max-w-[70ch] text-[13px] text-text-muted">
          Um ponto para cada sinal: acesso nos últimos 7 dias, 10 pedidos ou mais, lista de compras
          montada e mais de uma pessoa na loja. Três ou quatro pontos é alta, dois é média. É uma
          regra, não uma previsão.
        </p>
      </Cell>
    </Board>
  );
}

export function RiskScreen() {
  const stores = useStores();
  return (
    <>
      <PageHeader title="Cancelamentos e risco" />
      <Loaded query={stores}>{(list) => <AtRisk list={list} />}</Loaded>
    </>
  );
}

function AtRisk({ list }: { list: AdminStoreDto[] }) {
  const now = new Date();
  const risky = list.flatMap((store) => {
    const risk = riskOf(store, now);
    return risk ? [{ store, risk }] : [];
  });
  const count = (reason: Contact['reason']) =>
    risky.filter((item) => item.risk.reason === reason).length;
  return (
    <Board>
      <div className="grid gap-px sm:grid-cols-3">
        <Figure label="Canceladas" value={count('canceled')} />
        <Figure label="Com pagamento atrasado" value={count('past_due')} />
        <Figure
          label="Usando menos ou paradas"
          value={count('idle')}
          note="14 dias sem pedido, ou metade dos pedidos do mês anterior"
        />
      </div>
      <Cell title="Ainda dá para salvar">
        <ContactList
          label="Lojas em risco"
          empty="Nenhuma loja em risco agora."
          rows={risky.map(({ store, risk }) => ({
            store,
            reason: risk.reason,
            facts: (
              <>
                <span className="w-52 text-[13px]">
                  <Dot tone={risk.tone}>{risk.label}</Dot>
                </span>
                <Fact label="Último acesso">{when(store.lastSeenAt)}</Fact>
              </>
            ),
          }))}
        />
      </Cell>
    </Board>
  );
}

export function SubscriptionsScreen() {
  const stores = useStores();
  return (
    <>
      <PageHeader title="Assinaturas" />
      <Loaded query={stores}>{(list) => <Subscriptions list={list} />}</Loaded>
    </>
  );
}

function Subscriptions({ list }: { list: AdminStoreDto[] }) {
  const [open, setOpen] = useState<AdminStoreDto>();
  const parts = PLAN_IDS.map((id, index) => ({
    id,
    value: list.filter((store) => store.plan === id).length,
    color: SERIES[index]!,
  }));
  return (
    <Board>
      <div className="grid gap-px sm:grid-cols-3 xl:grid-cols-5">
        {SUBSCRIPTION_STATUSES.map((status) => (
          <Figure
            key={status}
            label={statusLabels[status]}
            value={list.filter((store) => store.status === status).length}
          />
        ))}
      </div>
      <div className="grid gap-px lg:grid-cols-2">
        <Cell title="Lojas por plano">
          <div className="flex flex-wrap items-center gap-6">
            <Donut parts={parts} center={String(list.length)} caption="lojas" />
            <ul className="flex-1 text-[13px]">
              {parts.map((part) => (
                <li key={part.id} className="flex items-center gap-2 py-1">
                  <span
                    aria-hidden
                    className="size-2.5 rounded-[2px]"
                    style={{ background: part.color }}
                  />
                  {PLANS[part.id].name}
                  <span className="ml-auto text-text-muted">{part.value}</span>
                </li>
              ))}
            </ul>
          </div>
        </Cell>
        <Cell title="Passariam do limite do plano" aside="pedidos em 30 dias">
          <Ranking
            empty="Nenhuma loja acima do limite de pedidos do plano dela."
            color="var(--chart-3)"
            rows={list.flatMap((store) => {
              const limit = PLANS[store.plan].ordersPerMonth;
              return limit !== null && store.orders30 > limit
                ? [
                    {
                      key: store.organizationId,
                      label: `${store.name} · ${PLANS[store.plan].name}`,
                      value: store.orders30,
                      text: `${store.orders30} de ${limit}`,
                      onOpen: () => setOpen(store),
                    },
                  ]
                : [];
            })}
          />
        </Cell>
      </div>
      {open ? <StoreSheet store={open} onClose={() => setOpen(undefined)} /> : null}
    </Board>
  );
}
