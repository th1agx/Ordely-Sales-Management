'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useRef } from 'react';
import { PageHeader } from '@/components/page-header';
import { useSession } from '@/features/session/session-gate';
import { messages } from '@/messages/pt-BR';
import type { SettingsArea } from './settings-area';

const AREAS: { id: SettingsArea; label: string; detail: string }[] = [
  { id: 'identidade', label: 'Identidade da loja', detail: 'Organização e logo' },
  { id: 'operacao', label: 'Operação e mensagens', detail: 'Contato, vendas e mensagens' },
  { id: 'integracoes', label: 'Integrações e taxas', detail: 'Site, recebimentos e câmbio' },
];

const item = (active: boolean) =>
  `flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-sm px-3 text-left text-[13.5px] lg:w-full ${
    active
      ? 'bg-accent-subtle font-semibold text-accent-text'
      : 'font-medium text-text-muted hover:bg-surface-subtle hover:text-text'
  }`;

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
    ...(can('team.manage') ? [{ href: '/configuracoes/equipe', label: 'Equipe' }] : []),
    { href: '/configuracoes/plano', label: 'Plano' },
    {
      href: can('store.manage') ? '/configuracoes/conta' : '/configuracoes',
      label: 'Minha conta',
    },
  ];
  const nav = useRef<HTMLElement>(null);
  // No celular a lista rola de lado: o item da tela aberta precisa estar à vista.
  useEffect(() => {
    const list = nav.current;
    const current = list?.querySelector<HTMLElement>('[aria-current], [aria-pressed="true"]');
    if (list && current) list.scrollLeft = current.offsetLeft - list.offsetLeft - 16;
  }, [pathname, area]);
  const group = 'hidden px-3 pb-1 text-[12px] font-bold text-text-muted lg:block';
  return (
    <>
      <PageHeader title={messages.nav.settings} description={organization.name} />
      <div className="grid items-start gap-5 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-10">
        <nav
          ref={nav}
          aria-label="Configurações"
          className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] lg:sticky lg:top-6 lg:mx-0 lg:flex-col lg:gap-5 lg:overflow-visible lg:px-0"
        >
          {can('store.manage') ? (
            <div className="flex gap-1 lg:flex-col">
              <p className={group}>Loja</p>
              {AREAS.map(({ id, label, detail }) =>
                onArea ? (
                  <button
                    type="button"
                    key={id}
                    aria-pressed={area === id}
                    aria-controls={id}
                    title={detail}
                    onClick={() => onArea(id)}
                    className={item(area === id)}
                  >
                    {label}
                  </button>
                ) : (
                  <Link
                    key={id}
                    href={`/configuracoes?area=${id}`}
                    title={detail}
                    className={item(false)}
                  >
                    {label}
                  </Link>
                ),
              )}
            </div>
          ) : null}
          <div className="flex gap-1 lg:flex-col">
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
                  {link.label}
                </Link>
              );
            })}
          </div>
        </nav>
        <div className="min-w-0 max-w-[960px]">{children}</div>
      </div>
    </>
  );
}
