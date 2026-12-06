'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PageHeader } from '@/components/page-header';
import { useSession } from '@/features/session/session-gate';
import { messages } from '@/messages/pt-BR';

/** Título das configurações e as partes que o perfil alcança. */
export function SettingsHeader() {
  const pathname = usePathname();
  const { can, organization } = useSession();
  const tabs = [
    ...(can('store.manage') ? [{ href: '/configuracoes', label: 'Loja' }] : []),
    ...(can('team.manage') ? [{ href: '/configuracoes/equipe', label: 'Equipe' }] : []),
    { href: '/configuracoes/plano', label: 'Plano' },
    {
      href: can('store.manage') ? '/configuracoes/conta' : '/configuracoes',
      label: 'Minha conta',
    },
  ];
  return (
    <>
      <PageHeader title={messages.nav.settings} description={organization.name} />
      <nav
        aria-label="Configurações"
        className="mb-6 flex gap-5 overflow-x-auto border-b border-border"
      >
        {tabs.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={`flex h-11 shrink-0 items-center border-b-2 px-0.5 text-[14px] transition-colors md:h-10 ${
                active
                  ? 'border-accent font-semibold text-text'
                  : 'border-transparent text-text-muted hover:text-text'
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
