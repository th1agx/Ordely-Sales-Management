'use client';

import {
  Boxes,
  ClipboardList,
  Home,
  type LucideIcon,
  Menu,
  Settings,
  Package,
  Plus,
  ShoppingBasket,
  Users,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type MouseEvent, type ReactNode, useState } from 'react';
import { messages } from '@/messages/pt-BR';
import { BrandMark } from './brand';
import { buttonClass } from './ui/button';
import { Sheet } from './ui/sheet';
import { ThemeToggle } from './theme-toggle';
import { Lens } from './ui/lens';
import { SlidingPill } from './ui/sliding-pill';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const appItems: NavItem[] = [
  { href: '/', label: messages.nav.dashboard, icon: Home },
  {
    href: '/pedidos',
    label: messages.nav.orders,
    icon: ClipboardList,
  },
  {
    href: '/compras',
    label: messages.nav.purchasing,
    icon: ShoppingBasket,
  },
  {
    href: '/estoque',
    label: messages.nav.stock,
    icon: Boxes,
  },
  {
    href: '/financeiro',
    label: messages.nav.finance,
    icon: Wallet,
  },
  {
    href: '/clientes',
    label: messages.nav.customers,
    icon: Users,
  },
  {
    href: '/produtos',
    label: messages.nav.products,
    icon: Package,
  },
];

export const settingsItem: NavItem = {
  href: '/configuracoes',
  label: messages.nav.settings,
  icon: Settings,
};

/** O vidro das peças do topo: mais fechado, porque o conteúdo passa por baixo. */
const CAPSULE = 'relative flex rounded-full border border-border float';

/**
 * O destino clicado, até a tela trocar: a aba acende no clique, sem esperar o servidor. Cliques que
 * abrem outra aba do navegador não contam.
 */
function useDestination() {
  const pathname = usePathname();
  const [going, setGoing] = useState({ from: '', to: '' });
  const follow = (href: string) => (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    setGoing({ from: pathname, to: href });
  };
  return { pathname: going.from === pathname ? going.to : pathname, follow };
}

const ROOTS = new Set(['/', '/prototipo']);

function isActive(pathname: string, href: string): boolean {
  return ROOTS.has(href) ? pathname === href : pathname.startsWith(href);
}

interface NavigationProps {
  items?: NavItem[];
  newOrderHref?: string;
  /** Destinos secundários: à direita no desktop, menu "Mais" no celular. */
  footerItems?: NavItem[];
  /** Conta e organização ativa: à direita no desktop, no "Mais" do celular. */
  account?: ReactNode;
}

/**
 * A navegação do desktop, no alto da tela (DESIGN §9): a marca à esquerda, os destinos numa
 * cápsula no centro e, à direita, Configurações e a conta. Fica à vista ao rolar.
 */
export function TopBar({
  items = appItems,
  newOrderHref,
  footerItems = [settingsItem],
  account,
}: NavigationProps) {
  const { pathname, follow } = useDestination();
  return (
    <header className="top-fade pointer-events-none sticky top-0 z-20 hidden px-6 pt-4 pb-2 *:pointer-events-auto md:block print:hidden">
      <div className="mx-auto grid max-w-[1320px] grid-cols-[1fr_auto_1fr] items-center gap-3">
        <Link
          href={items[0]?.href ?? '/'}
          className="flex w-fit items-center gap-2 text-[16px] font-semibold tracking-[-0.02em]"
        >
          <BrandMark size={30} />
          <span className="max-lg:sr-only">{messages.brand}</span>
        </Link>
        <nav aria-label="Principal" className={`${CAPSULE} p-1`}>
          <Lens />
          <SlidingPill className="inset-y-1 rim-accent bg-accent" />
          {items.map(({ href, label }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                prefetch
                onClick={follow(href)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex h-9 items-center rounded-full px-2.5 text-[13px] font-medium transition-colors duration-200 lg:px-4 lg:text-[13.5px] ${
                  active ? 'text-on-accent' : 'text-text-muted hover:text-text'
                }`}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center justify-end gap-2">
          {newOrderHref ? (
            <Link href={newOrderHref} className={buttonClass('primary')}>
              {messages.nav.newOrder}
            </Link>
          ) : null}
          {footerItems.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                prefetch
                onClick={follow(href)}
                aria-label={label}
                title={label}
                aria-current={active ? 'page' : undefined}
                className={`${CAPSULE} size-11 items-center justify-center ${
                  active ? 'text-accent-text' : 'text-text-muted hover:text-text'
                }`}
              >
                <Lens />
                <Icon size={18} aria-hidden />
              </Link>
            );
          })}
          <span className={CAPSULE}>
            <Lens />
            <ThemeToggle className="size-[42px]!" />
          </span>
          {account ? (
            <div className={CAPSULE}>
              <Lens />
              {account}
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

export function BottomNav({
  items = appItems.slice(0, 3),
  newOrderHref,
  footerItems = [...appItems.slice(3), settingsItem],
  account,
}: NavigationProps) {
  const { pathname, follow } = useDestination();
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
        prefetch
        onClick={follow(href)}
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
        </ul>
        <div className="mt-2 flex items-center justify-between pl-3 text-[16px]">
          Tema
          <ThemeToggle className="border border-border bg-surface rim" />
        </div>
        {account ? <div className="mt-4 border-t border-border pt-4">{account}</div> : null}
      </Sheet>
      <nav
        aria-label="Principal"
        className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-20 grid auto-cols-fr grid-flow-col rounded-[28px] border border-border-strong float md:hidden"
      >
        <Lens />
        {items.slice(0, middle).map(renderLink)}
        {newOrderHref ? (
          <Link
            href={newOrderHref}
            aria-label={messages.nav.newOrder}
            className="flex h-16 items-center justify-center"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-on-accent rim-accent">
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
