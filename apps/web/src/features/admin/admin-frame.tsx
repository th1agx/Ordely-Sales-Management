'use client';

import {
  Activity,
  Clock,
  CreditCard,
  LayoutDashboard,
  ListChecks,
  type LucideIcon,
  SlidersHorizontal,
  Store,
  TrendingDown,
  Users,
  Wallet,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { BrandMark } from '@/components/brand';
import { EmptyState } from '@/components/page-header';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button, buttonClass } from '@/components/ui/button';
import { AppLoader } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { auth } from '@/features/auth/api';
import { useMe } from '@/features/session/use-me';
import { TwoFactorSection } from '@/features/settings/two-factor-section';
import { ApiError } from '@/lib/api';
import { withReturn } from '@/lib/safe-path';
import { adminApi } from './api';

/**
 * A moldura da administração da plataforma, separada da do cliente: não pede loja ativa e não
 * mostra nada dela. É conveniência de interface: quem protege os dados é a API.
 */
export function AdminFrame({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const notify = useToast();
  const pathname = usePathname();
  const me = useMe();
  const signedOut = me.error instanceof ApiError && me.error.status === 401;
  const signOut = useMutation({
    mutationFn: auth.signOut,
    onSuccess: () => {
      queryClient.clear();
      router.replace(withReturn('/entrar', '/admin'));
    },
    onError: () => notify('Não foi possível sair. Tente novamente.', 'error'),
  });

  useEffect(() => {
    if (signedOut) router.replace(withReturn('/entrar', '/admin'));
  }, [signedOut, router]);

  if (me.error && !signedOut) {
    return <Failure onRetry={() => me.refetch()} />;
  }
  if (!me.data) return <AppLoader />;
  const { user, platformAdmin, activeOrganizationId } = me.data;

  return (
    <div className="min-h-dvh bg-bg md:grid md:h-dvh md:grid-cols-[232px_minmax(0,1fr)] md:overflow-hidden md:bg-[var(--ink)]">
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>
      <aside className="ink-surface flex flex-col gap-3 px-3 py-3 md:min-h-0 md:overflow-y-auto md:[scrollbar-width:none]">
        <span className="flex items-center gap-2 px-2 font-semibold">
          <BrandMark />
          Ordely
          <span className="ml-auto text-xs font-normal text-text-muted">console</span>
        </span>
        {platformAdmin ? <AdminMenu /> : null}
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 md:mt-auto">
          <span className="w-full truncate px-2 text-[13px] text-text-muted">{user.email}</span>
          <ThemeToggle />
          {activeOrganizationId ? (
            <Link href="/" className={buttonClass('ghost', 'sm')}>
              Voltar ao app
            </Link>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            disabled={signOut.isPending}
            onClick={() => signOut.mutate()}
          >
            Sair
          </Button>
        </div>
      </aside>
      {/* A moldura em volta da tela é quem rola; a chave volta a rolagem ao topo a cada tela. */}
      <main
        key={pathname}
        id="conteudo"
        className="min-w-0 overflow-x-clip bg-bg px-4 pb-10 pt-4 md:my-2 md:mr-2 md:min-h-0 md:overflow-y-auto md:rounded-[10px] md:border md:border-border md:px-6 [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin]"
      >
        {platformAdmin ? (
          <SecondFactorGate enabled={user.twoFactorEnabled} onSignOut={() => signOut.mutate()}>
            {children}
          </SecondFactorGate>
        ) : (
          <EmptyState>Esta tela é de quem cuida da plataforma.</EmptyState>
        )}
      </main>
    </div>
  );
}

const MENU: [string, [string, string, LucideIcon][]][] = [
  [
    'Plataforma',
    [
      ['/admin', 'Visão geral', LayoutDashboard],
      ['/admin/lojas', 'Lojas', Store],
      ['/admin/usuarios', 'Usuários', Users],
    ],
  ],
  [
    'Negócio',
    [
      ['/admin/financeiro', 'Financeiro', Wallet],
      ['/admin/testes', 'Testes grátis', Clock],
      ['/admin/cancelamentos', 'Cancelamentos', TrendingDown],
      ['/admin/assinaturas', 'Assinaturas', CreditCard],
      ['/admin/planos', 'Planos', SlidersHorizontal],
    ],
  ],
  [
    'Operação',
    [
      ['/admin/tecnico', 'Técnico', Activity],
      ['/admin/auditoria', 'Auditoria', ListChecks],
    ],
  ],
];

function AdminMenu() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Console"
      className="flex gap-1 overflow-x-auto [scrollbar-width:none] md:flex-col md:overflow-visible"
    >
      {MENU.map(([group, items]) => (
        <div key={group} className="flex shrink-0 gap-1 md:flex-col md:gap-0.5">
          <p className="hidden px-2 pb-1 pt-3 text-xs text-text-faint md:block">{group}</p>
          {items.map(([href, label, Icon]) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? 'page' : undefined}
              className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-md px-2.5 text-[13px] text-text-muted hover:bg-surface hover:text-text aria-[current=page]:bg-surface-subtle aria-[current=page]:font-semibold aria-[current=page]:text-text md:min-h-9"
            >
              <Icon size={17} aria-hidden />
              {label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

function SecondFactorGate({
  enabled,
  onSignOut,
  children,
}: {
  enabled: boolean;
  onSignOut: () => void;
  children: ReactNode;
}) {
  // Quem liga a verificação aqui continua nesta etapa até guardar os códigos de reserva.
  const [settingUp, setSettingUp] = useState(!enabled);
  const session = useQuery({
    queryKey: ['admin', 'session', enabled],
    queryFn: adminApi.session,
    retry: false,
    staleTime: 0,
  });
  const refused = session.error instanceof ApiError && session.error.code === 'ADMIN_MFA_REQUIRED';

  if (settingUp) {
    return (
      <div className="flex max-w-[520px] flex-col gap-4">
        <p>
          Para administrar a plataforma, ligue a verificação em duas etapas. Se você só entra com o
          Google, crie antes uma senha em “Esqueci a senha”.
        </p>
        <TwoFactorSection enabled={enabled} />
        {enabled ? (
          <Button variant="primary" className="self-start" onClick={() => setSettingUp(false)}>
            Continuar para a administração
          </Button>
        ) : null}
      </div>
    );
  }
  if (session.data) return children;
  if (refused) {
    return (
      <EmptyState>
        <p>
          Entre de novo com e-mail, senha e o código do aplicativo autenticador. A entrada pelo
          Google não vale para administrar.
        </p>
        <Button variant="primary" className="mt-4" onClick={onSignOut}>
          Sair e entrar de novo
        </Button>
      </EmptyState>
    );
  }
  if (session.error) return <Failure onRetry={() => session.refetch()} />;
  return <AppLoader />;
}

function Failure({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <p role="alert">Não foi possível carregar a administração.</p>
      <Button onClick={onRetry}>Tentar novamente</Button>
    </div>
  );
}
