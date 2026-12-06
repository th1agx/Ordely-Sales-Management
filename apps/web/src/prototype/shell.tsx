'use client';

import { ClipboardList, Home, ShoppingBasket } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { type ReactNode, useState } from 'react';
import { BottomNav, type NavItem, Sidebar } from '@/components/navigation';

const items: NavItem[] = [
  { href: '/prototipo', label: 'Painel', icon: Home },
  { href: '/prototipo/pedidos', label: 'Pedidos', icon: ClipboardList },
  { href: '/prototipo/compras', label: 'Compras', icon: ShoppingBasket },
];

const NEW_ORDER = '/prototipo/pedidos/novo';

type Theme = 'system' | 'light' | 'dark';
const themeLabels: Record<Theme, string> = { system: 'Sistema', light: 'Claro', dark: 'Escuro' };
const nextTheme: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };

export function PrototypeShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [theme, setTheme] = useState<Theme>('system');
  const focused = pathname === NEW_ORDER;

  function cycleTheme() {
    const next = nextTheme[theme];
    if (next === 'system') delete document.documentElement.dataset['theme'];
    else document.documentElement.dataset['theme'] = next;
    setTheme(next);
  }

  return (
    <div className="flex min-h-dvh">
      <Sidebar items={items} newOrderHref={NEW_ORDER} footerItems={[]} themeToggle={false} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center justify-between gap-3 bg-surface-subtle px-4 text-xs text-text-muted">
          <span>Protótipo · dados fictícios</span>
          <button
            type="button"
            onClick={cycleTheme}
            className="h-8 shrink-0 font-semibold text-text"
          >
            Tema: {themeLabels[theme]}
          </button>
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
