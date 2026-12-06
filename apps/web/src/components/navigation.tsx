'use client';

import {
  Boxes,
  ClipboardList,
  Home,
  type LucideIcon,
  Menu,
  Settings,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ShoppingBasket,
  Users,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode, useState, useSyncExternalStore } from 'react';
import { messages } from '@/messages/pt-BR';
import { BrandMark } from './brand';
import { ThemeToggle } from './theme-toggle';
import { Sheet } from './ui/sheet';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Grupo do menu lateral (DESIGN §5). */
  group?: string;
}

export const appItems: NavItem[] = [
  { href: '/', label: messages.nav.dashboard, icon: Home, group: messages.nav.groups.operation },
  {
    href: '/pedidos',
    label: messages.nav.orders,
    icon: ClipboardList,
    group: messages.nav.groups.operation,
  },
  {
    href: '/compras',
    label: messages.nav.purchasing,
    icon: ShoppingBasket,
    group: messages.nav.groups.operation,
  },
  {
    href: '/estoque',
    label: messages.nav.stock,
    icon: Boxes,
    group: messages.nav.groups.operation,
  },
  {
    href: '/financeiro',
    label: messages.nav.finance,
    icon: Wallet,
    group: messages.nav.groups.money,
  },
  {
    href: '/clientes',
    label: messages.nav.customers,
    icon: Users,
    group: messages.nav.groups.records,
  },
  {
    href: '/produtos',
    label: messages.nav.products,
    icon: Package,
    group: messages.nav.groups.records,
  },
];

export const settingsItem: NavItem = {
  href: '/configuracoes',
  label: messages.nav.settings,
  icon: Settings,
};

const ROOTS = new Set(['/', '/prototipo']);

function isActive(pathname: string, href: string): boolean {
  return ROOTS.has(href) ? pathname === href : pathname.startsWith(href);
}

interface NavigationProps {
  items?: NavItem[];
  newOrderHref?: string;
  /** Destinos secundários: rodapé do menu lateral no desktop, menu "Mais" no celular. */
  footerItems?: NavItem[];
  /** Conta e organização ativa: no alto do menu lateral, no "Mais" do celular. */
  account?: ReactNode;
  /** O protótipo tem o seletor de tema dele. */
  themeToggle?: boolean;
}

const COLLAPSED_KEY = 'ordely.sidebar.collapsed';
const COLLAPSED_EVENT = 'ordely:sidebar';

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

function subscribeCollapsed(onChange: () => void) {
  window.addEventListener(COLLAPSED_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(COLLAPSED_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/**
 * Menu lateral escuro: a marca no alto, o pedido novo e os destinos em grupos, com ícone e nome; no
 * rodapé, Configurações e a conta (DESIGN §9). A marca é também o botão de recolher: ao passar o
 * mouse ou focar, ela vira o ícone do painel. Recolhido, o menu fica só com os ícones; a escolha
 * fica guardada no navegador.
 */
export function Sidebar({
  items = appItems,
  newOrderHref,
  footerItems = [settingsItem],
  account,
  themeToggle = true,
}: NavigationProps) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  const toggle = () => {
    try {
      localStorage.setItem(COLLAPSED_KEY, collapsed ? '0' : '1');
    } catch {
      // Sem armazenamento, o menu não recolhe.
    }
    window.dispatchEvent(new Event(COLLAPSED_EVENT));
  };
  const home = items[0]?.href ?? '/';
  const toggleName = collapsed ? 'Abrir o menu' : 'Recolher o menu';
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  const renderLink = ({ href, label, icon: Icon }: NavItem) => {
    const active = isActive(pathname, href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? 'page' : undefined}
        // Recolhido, o nome vira a dica e o nome acessível.
        aria-label={collapsed ? label : undefined}
        title={collapsed ? label : undefined}
        className={`flex h-9 items-center gap-2.5 overflow-hidden rounded-md px-[11.5px] text-[13.5px] font-medium ${
          active
            ? 'bg-surface-subtle text-text'
            : 'text-text-muted hover:bg-surface hover:text-text'
        }`}
      >
        <Icon size={17} aria-hidden className={`shrink-0 ${active ? 'text-accent-text' : ''}`} />
        <span className={`whitespace-nowrap ${fade}`}>{label}</span>
      </Link>
    );
  };
  // Recolher anima a largura; nomes e títulos esmaecem no lugar, sem mudar a altura de nada.
  const fade = `transition-[opacity,visibility] duration-200 motion-reduce:transition-none ${
    collapsed ? 'invisible opacity-0' : ''
  }`;
  const groups: [string | undefined, NavItem[]][] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last && last[0] === item.group) last[1].push(item);
    else groups.push([item.group, [item]]);
  }

  return (
    <aside
      className={`ink-surface sticky top-0 hidden h-dvh shrink-0 flex-col gap-3 overflow-x-hidden overflow-y-auto px-2 py-3 transition-[width] duration-200 ease-out motion-reduce:transition-none md:flex ${
        collapsed ? 'w-14' : 'w-[232px]'
      }`}
    >
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={toggle}
          aria-label={toggleName}
          aria-expanded={!collapsed}
          title={toggleName}
          className="group relative flex h-9 w-9 shrink-0 items-center justify-center rounded-md hover:bg-surface focus-visible:bg-surface"
        >
          <span className="group-hover:opacity-0 group-focus-visible:opacity-0">
            <BrandMark size={26} />
          </span>
          <ToggleIcon
            size={18}
            aria-hidden
            className="absolute text-text-muted opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
          />
        </button>
        <Link
          href={home}
          tabIndex={collapsed ? -1 : undefined}
          className={`whitespace-nowrap text-[15px] font-bold tracking-[-0.02em] ${fade}`}
        >
          {messages.brand}
        </Link>
      </div>
      {newOrderHref ? (
        <Link
          href={newOrderHref}
          aria-label={collapsed ? messages.nav.newOrder : undefined}
          title={collapsed ? messages.nav.newOrder : undefined}
          className="relative flex h-9 items-center justify-center overflow-hidden rounded-md bg-accent text-[13.5px] font-semibold text-on-accent hover:bg-accent-hover"
        >
          {/* O nome e o "+" trocam de lugar esmaecendo, enquanto o botão encolhe. */}
          <span className={`whitespace-nowrap ${fade}`}>{messages.nav.newOrder}</span>
          <Plus
            size={18}
            aria-hidden
            className={`absolute transition-opacity duration-200 motion-reduce:transition-none ${collapsed ? 'opacity-100' : 'opacity-0'}`}
          />
        </Link>
      ) : null}
      <nav aria-label="Principal" className="flex flex-col">
        {groups.map(([group, links]) => (
          // Recolhido, os títulos e o espaço entre os grupos fecham, e os ícones ficam juntos.
          <div
            key={group ?? links[0]?.href}
            className={`flex flex-col gap-0.5 transition-[padding] duration-200 ease-out motion-reduce:transition-none ${
              collapsed ? 'pb-0.5' : 'pb-3'
            }`}
          >
            {group ? (
              <p
                aria-hidden={collapsed || undefined}
                className={`flex items-end overflow-hidden whitespace-nowrap px-2.5 text-[11.5px] font-semibold text-text-muted transition-[height,padding,opacity,visibility] duration-200 ease-out motion-reduce:transition-none ${
                  collapsed ? 'invisible h-0 pb-0 opacity-0' : 'h-7 pb-1'
                }`}
              >
                {group}
              </p>
            ) : null}
            {links.map(renderLink)}
          </div>
        ))}
      </nav>
      {/* O tema, Configurações e a conta ficam juntos, no rodapé. */}
      <div className="mt-auto flex flex-col gap-1 border-t border-border pt-3">
        {themeToggle ? <ThemeToggle className="my-2 shrink-0 self-center" /> : null}
        {footerItems.length > 0 ? (
          <nav aria-label="Configurações" className="flex flex-col gap-0.5">
            {footerItems.map(renderLink)}
          </nav>
        ) : null}
        {account ? <div className={`min-w-[216px] ${fade}`}>{account}</div> : null}
      </div>
    </aside>
  );
}

export function BottomNav({
  items = appItems.slice(0, 3),
  newOrderHref,
  footerItems = [...appItems.slice(3), settingsItem],
  account,
}: NavigationProps) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const middle = 2;
  const moreActive = footerItems.some((item) => isActive(pathname, item.href));
  const itemClass = (active: boolean) =>
    `flex h-16 flex-col items-center justify-center gap-1 text-[11px] ${
      active ? 'font-semibold text-text' : 'text-text-muted'
    }`;
  const renderLink = ({ href, label, icon: Icon }: NavItem) => {
    const active = isActive(pathname, href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? 'page' : undefined}
        className={itemClass(active)}
      >
        <Icon size={20} aria-hidden className={active ? 'text-accent-text' : ''} /> {label}
      </Link>
    );
  };
  return (
    <>
      <Sheet open={moreOpen} title={messages.nav.more} onClose={() => setMoreOpen(false)}>
        <ul className="flex flex-col gap-1">
          {footerItems.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={isActive(pathname, href) ? 'page' : undefined}
                onClick={() => setMoreOpen(false)}
                className="flex h-13 items-center gap-3 rounded-sm px-3 text-[16px] hover:bg-surface-subtle aria-[current=page]:bg-surface-subtle aria-[current=page]:font-semibold"
              >
                <Icon size={20} aria-hidden className="text-text-muted" /> {label}
              </Link>
            </li>
          ))}
          <li className="flex h-13 items-center justify-center">
            <ThemeToggle />
          </li>
        </ul>
        {account ? <div className="mt-4 border-t border-border pt-4">{account}</div> : null}
      </Sheet>
      <nav
        aria-label="Principal"
        className="ink-surface fixed inset-x-0 bottom-0 z-20 grid auto-cols-fr grid-flow-col pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {items.slice(0, middle).map(renderLink)}
        {newOrderHref ? (
          <Link
            href={newOrderHref}
            aria-label={messages.nav.newOrder}
            className="flex h-16 items-center justify-center"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-sm bg-accent text-on-accent">
              <Plus size={24} aria-hidden />
            </span>
          </Link>
        ) : null}
        {items.slice(middle).map(renderLink)}
        {footerItems.length > 0 ? (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(true)}
            className={itemClass(moreActive)}
          >
            <Menu size={20} aria-hidden className={moreActive ? 'text-accent-text' : ''} />
            {messages.nav.more}
          </button>
        ) : null}
      </nav>
    </>
  );
}
