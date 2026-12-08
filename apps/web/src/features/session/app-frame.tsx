'use client';

import type { Permission } from '@ordely/domain';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { BottomNav, Sidebar, appItems, settingsItem } from '@/components/navigation';
import { EmptyState } from '@/components/page-header';
import { buttonClass } from '@/components/ui/button';
import { SubscriptionNotice } from '@/features/plans/subscription-notice';
import { AccountButton, AccountPanel } from './account-menu';
import { SessionGate, useSession } from './session-gate';

/** Telas de preenchimento, em que o rodapé do celular é do botão de salvar. */
const FORM_ROUTES = /^\/pedidos\/(novo|[^/]+\/editar)$/;

/** Telas que pedem mais do que consultar. O que elas mostram, a API também protege. */
const ROUTE_PERMISSIONS: [RegExp, Permission][] = [
  [FORM_ROUTES, 'sales.write'],
  [/^\/compras(\/|$)/, 'purchasing'],
  [/^\/estoque/, 'purchasing'],
  [/^\/financeiro/, 'finance.read'],
  [/^\/configuracoes\/equipe/, 'team.manage'],
];

/** O item de menu some para quem não alcança a tela dele. */
const allowedBy = (href: string) => ROUTE_PERMISSIONS.find(([route]) => route.test(href))?.[1];

export function AppFrame({ children }: { children: ReactNode }) {
  return (
    <SessionGate>
      <Frame>{children}</Frame>
    </SessionGate>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { can } = useSession();
  const needed = allowedBy(pathname);
  const items = appItems.filter((item) => {
    const permission = allowedBy(item.href);
    return !permission || can(permission);
  });

  return (
    <div className="flex min-h-dvh md:bg-ink print:bg-transparent">
      <Sidebar
        items={items}
        account={<AccountButton />}
        {...(can('sales.write') ? { newOrderHref: '/pedidos/novo' } : {})}
      />
      <main
        id="conteudo"
        className="min-w-0 flex-1 overflow-clip bg-bg px-4 pb-24 md:my-2 md:mr-2 md:rounded-[10px] md:border md:border-border md:px-8 md:pb-10 md:pt-5 print:m-0 print:rounded-none print:border-0 print:p-0"
      >
        <div className="mx-auto max-w-[1320px]">
          <SubscriptionNotice />
          {needed && !can(needed) ? (
            <div className="pt-6">
              <EmptyState>
                <p>Seu perfil não permite acessar esta tela.</p>
                <Link href="/" className={buttonClass('secondary', 'md', 'mt-4')}>
                  Ir para o painel
                </Link>
              </EmptyState>
            </div>
          ) : (
            children
          )}
        </div>
      </main>
      {FORM_ROUTES.test(pathname) ? null : (
        <BottomNav
          items={items.slice(0, 3)}
          footerItems={[...items.slice(3), settingsItem]}
          {...(can('sales.write') ? { newOrderHref: '/pedidos/novo' } : {})}
          account={<AccountPanel />}
        />
      )}
    </div>
  );
}
