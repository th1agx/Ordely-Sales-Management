'use client';

import { ClipboardList, Home, ShoppingBasket } from 'lucide-react';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { BottomNav, type NavItem, TopBar } from '@/components/navigation';

const items: NavItem[] = [
  { href: '/prototipo', label: 'Painel', icon: Home },
  { href: '/prototipo/pedidos', label: 'Pedidos', icon: ClipboardList },
  { href: '/prototipo/compras', label: 'Compras', icon: ShoppingBasket },
];

const NEW_ORDER = '/prototipo/pedidos/novo';

export function PrototypeShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const focused = pathname === NEW_ORDER;

  return (
    <div className="relative isolate flex min-h-dvh flex-col">
      <TopBar items={items} newOrderHref={NEW_ORDER} footerItems={[]} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center justify-between gap-3 bg-surface-subtle px-4 text-xs text-text-muted">
          <span>Protótipo · dados fictícios</span>
        </p>
        <main
          id="conteudo"
          className={`px-4 md:px-4 md:pb-8 md:pt-4 ${focused ? 'pb-44' : 'pb-24'}`}
        >
          <div className="mx-auto max-w-[1280px]">{children}</div>
        </main>
      </div>
      {focused ? null : <BottomNav items={items} newOrderHref={NEW_ORDER} footerItems={[]} />}
    </div>
  );
}
