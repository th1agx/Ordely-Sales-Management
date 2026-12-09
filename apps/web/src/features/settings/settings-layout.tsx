'use client';

import { useQuery } from '@tanstack/react-query';
import {
  Link2,
  type LucideIcon,
  MessageCircle,
  ShieldCheck,
  Store,
  Users,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useRef } from 'react';
import { PageHeader } from '@/components/page-header';
import { Initials } from '@/components/ui/initials';
import { type KeyFigure, KeyFigures } from '@/components/ui/key-figures';
import { amountIn, usdRateText } from '@/features/orders/labels';
import { useUsdRate } from '@/features/orders/usd';
import { useSubscription } from '@/features/plans/use-subscription';
import { useSession } from '@/features/session/session-gate';
import { messages } from '@/messages/pt-BR';
import { settingsApi } from './api';
import { roleLabels } from '@/features/session/roles';
import type { SettingsArea } from './settings-area';

const AREAS: { id: SettingsArea; label: string; detail: string; icon: LucideIcon }[] = [
  { id: 'identidade', label: 'Identidade da loja', detail: 'Organização e logo', icon: Store },
  {
    id: 'operacao',
    label: 'Operação e mensagens',
    detail: 'Contato, vendas e mensagens',
    icon: MessageCircle,
  },
  {
    id: 'integracoes',
    label: 'Integrações e taxas',
    detail: 'Site, recebimentos e câmbio',
    icon: Link2,
  },
];

const item = (active: boolean) =>
  `flex min-h-11 shrink-0 items-center gap-3 whitespace-nowrap rounded-md border px-3 text-left text-[13.5px] lg:min-h-15 lg:w-full ${
    active
      ? 'border-accent bg-accent-subtle font-semibold text-accent-text'
      : 'border-border bg-surface font-medium hover:bg-surface-subtle'
  }`;

/** O desenho, o nome e, no computador, o que há dentro. */
function Entry({ icon: Icon, label, detail }: { icon: LucideIcon; label: string; detail: string }) {
  return (
    <>
      <Icon size={18} aria-hidden className="hidden shrink-0 lg:block" />
      <span className="min-w-0">
        <span className="block truncate">{label}</span>
        <span aria-hidden className="hidden truncate text-xs font-normal text-text-muted lg:block">
          {detail}
        </span>
      </span>
    </>
  );
}

/** Equipe, plano e dólar: o que a loja já sabe sobre si. */
function Figures() {
  const { can, organization } = useSession();
  const members = useQuery({
    queryKey: ['members'],
    queryFn: settingsApi.members,
    enabled: can('team.manage'),
  });
  const subscription = useSubscription().data;
  const rate = usdRateText(organization.baseCurrency, useUsdRate());
  const people = members.data?.filter((member) => member.active);
  const figures: KeyFigure[] = [
    ...(subscription
      ? [
          {
            label: 'Plano',
            value: subscription.planName,
            note: `${subscription.usage.ordersThisMonth}${
              subscription.limits.ordersPerMonth === null
                ? ''
                : ` de ${subscription.limits.ordersPerMonth}`
            } pedidos neste mês`,
          },
        ]
      : []),
    ...(people
      ? [
          {
            label: 'Equipe',
            value: `${people.length} ${people.length === 1 ? 'pessoa' : 'pessoas'}`,
            note: people.map((member) => member.name.split(' ')[0]).join(', '),
          },
        ]
      : []),
    ...(rate
      ? [{ label: 'Dólar de agora', value: rate.split(' = ')[1] ?? rate, note: 'por US$ 1,00' }]
      : []),
  ];
  return figures.length > 0 ? <KeyFigures figures={figures} /> : null;
}

/** Como a loja aparece para quem paga pelo link: um exemplo, sem ação. */
function Preview() {
  const { organization } = useSession();
  const amount = amountIn(organization.baseCurrency);
  return (
    <div aria-hidden className="overflow-hidden rounded-lg border border-border bg-surface">
      <div className="bg-[#3d2494] px-5 py-3.5 text-white">
        <p className="text-xs text-[#ddd6fb]">O cliente recebe assim (exemplo)</p>
        <p className="truncate text-[16px] font-semibold">{organization.name}</p>
      </div>
      <div className="px-5 py-4">
        <p className="text-xs text-text-muted">Total</p>
        <p className="font-display text-[28px] font-semibold leading-9">{amount('18990')}</p>
        <p className="mt-3 rounded-md bg-accent py-2.5 text-center text-[13px] font-semibold text-on-accent">
          Pagar
        </p>
      </div>
    </div>
  );
}

/** Quem trabalha na loja, ao lado do que se configura. */
function Team() {
  const { can } = useSession();
  const members = useQuery({
    queryKey: ['members'],
    queryFn: settingsApi.members,
    enabled: can('team.manage'),
  });
  const people = members.data?.filter((member) => member.active) ?? [];
  if (people.length === 0) return null;
  return (
    <section aria-label="Quem trabalha na loja">
      <h2 className="pb-2 text-[14px] font-semibold">Equipe</h2>
      <ul className="row-list">
        {people.map((member) => (
          <li key={member.userId} className="flex min-h-16 items-center gap-3 py-2">
            <Initials name={member.name} />
            <span className="min-w-0">
              <span className="block truncate text-[13.5px] font-semibold">{member.name}</span>
              <span className="block text-xs text-text-muted">{roleLabels[member.role]}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * As Configurações com uma navegação só: à esquerda, em grupos, tudo o que o perfil alcança; no
 * celular, a mesma lista numa linha que rola. Na própria tela da loja, as áreas trocam sem
 * recarregar (`onArea`), para o que está sendo preenchido não se perder.
 */
export function SettingsLayout({
  area,
  onArea,
  children,
}: {
  area?: SettingsArea;
  onArea?: (area: SettingsArea) => void;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { can, organization } = useSession();
  const links = [
    ...(can('team.manage')
      ? [
          {
            href: '/configuracoes/equipe',
            label: 'Equipe',
            detail: 'Pessoas e convites',
            icon: Users,
          },
        ]
      : []),
    { href: '/configuracoes/plano', label: 'Plano', detail: 'Assinatura e uso', icon: Wallet },
    {
      href: can('store.manage') ? '/configuracoes/conta' : '/configuracoes',
      label: 'Minha conta',
      detail: 'Senha e acesso',
      icon: ShieldCheck,
    },
  ];
  const nav = useRef<HTMLElement>(null);
  // No celular a lista rola de lado: o item da tela aberta precisa estar à vista.
  useEffect(() => {
    const list = nav.current;
    const current = list?.querySelector<HTMLElement>('[aria-current], [aria-pressed="true"]');
    if (list && current) list.scrollLeft = current.offsetLeft - list.offsetLeft - 16;
  }, [pathname, area]);
  const group = 'hidden pb-0.5 text-[12px] font-bold text-text-muted lg:block';
  // A prévia acompanha o que muda a cara da loja.
  const preview = area === 'identidade';
  return (
    <>
      <PageHeader
        title={messages.nav.settings}
        description={organization.name}
        mark={
          <span aria-hidden className="rounded-md bg-white p-1">
            <Initials name={organization.name} />
          </span>
        }
      >
        <Figures />
      </PageHeader>
      <div
        className={`grid items-start gap-5 lg:grid-cols-[250px_minmax(0,1fr)] ${
          preview ? 'xl:grid-cols-[230px_minmax(0,1fr)_270px]' : ''
        }`}
      >
        <nav
          ref={nav}
          aria-label="Configurações"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:sticky lg:top-6 lg:mx-0 lg:flex-col lg:gap-5 lg:overflow-visible lg:px-0"
        >
          {can('store.manage') ? (
            <div className="flex gap-2 lg:flex-col">
              <p className={group}>Loja</p>
              {AREAS.map((entry) =>
                onArea ? (
                  <button
                    type="button"
                    key={entry.id}
                    aria-pressed={area === entry.id}
                    aria-controls={entry.id}
                    title={entry.detail}
                    onClick={() => onArea(entry.id)}
                    className={item(area === entry.id)}
                  >
                    <Entry {...entry} />
                  </button>
                ) : (
                  <Link
                    key={entry.id}
                    href={`/configuracoes?area=${entry.id}`}
                    title={entry.detail}
                    className={item(false)}
                  >
                    <Entry {...entry} />
                  </Link>
                ),
              )}
            </div>
          ) : null}
          <div className="flex gap-2 lg:flex-col">
            <p className={group}>Pessoas e conta</p>
            {links.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? 'page' : undefined}
                  className={item(active)}
                >
                  <Entry {...link} />
                </Link>
              );
            })}
          </div>
        </nav>
        <div className="min-w-0 max-w-[960px]">{children}</div>
        {preview ? (
          <div className="hidden flex-col gap-5 xl:flex">
            <Preview />
            <Team />
          </div>
        ) : null}
      </div>
    </>
  );
}
