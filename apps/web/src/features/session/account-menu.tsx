'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronsUpDown, LogOut, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DropdownMenu } from 'radix-ui';
import { buttonClass, Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { auth } from '@/features/auth/api';
import { api } from '@/lib/api';
import { StoreLogo } from './store-logo';
import { roleLabels } from './roles';
import { useSession } from './session-gate';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('');

function useAccount() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const notify = useToast();
  const change = useMutation({
    mutationFn: (organizationId: string) => api.post('/session/organization', { organizationId }),
    // Recarregar a página garante que nada da organização anterior sobreviva na memória.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    onSuccess: () => window.location.assign('/'),
    onError: () => notify('Não foi possível trocar de organização.', 'error'),
  });
  const signOut = useMutation({
    mutationFn: auth.signOut,
    onSuccess: () => {
      queryClient.clear();
      router.replace('/entrar');
    },
    onError: () => notify('Não foi possível sair. Tente novamente.', 'error'),
  });
  return { ...useSession(), change, signOut };
}

/** No topo: um botão que abre a troca de loja e a saída. */
export function AccountButton() {
  const { me, organization, change, signOut } = useAccount();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="flex h-[42px] items-center gap-2 rounded-full p-1 text-left hover:bg-surface data-[state=open]:bg-surface xl:pr-3">
        <StoreLogo
          organization={organization}
          className="h-8 w-8 shrink-0 overflow-hidden rounded-full"
          fallback={
            <span
              aria-hidden
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-subtle text-[12px] font-bold text-text"
            >
              {initials(organization.name)}
            </span>
          }
        />
        <span className="max-w-36 truncate text-[13px] font-medium max-xl:sr-only">
          {organization.name}
        </span>
        <span className="sr-only">{me.user.name}: conta e loja</span>
        <ChevronsUpDown size={14} aria-hidden className="shrink-0 text-text-muted max-xl:hidden" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side="bottom"
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="menu z-50 w-64 p-1.5"
        >
          <DropdownMenu.Label className="px-2.5 py-1.5">
            <span className="block truncate text-[14px] font-semibold">{me.user.name}</span>
            <span className="block truncate text-xs text-text-muted">{me.user.email}</span>
            <span className="block text-xs text-text-muted">{roleLabels[organization.role]}</span>
          </DropdownMenu.Label>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.RadioGroup
            aria-label="Organização ativa"
            value={organization.id}
            onValueChange={(id) => id !== organization.id && change.mutate(id)}
          >
            {me.organizations.map((option) => (
              <DropdownMenu.RadioItem
                key={option.id}
                value={option.id}
                disabled={change.isPending}
                className="menu-item justify-between"
              >
                <span className="truncate">{option.name}</span>
                <DropdownMenu.ItemIndicator>
                  <Check size={16} aria-hidden className="text-accent-text" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Item asChild className="menu-item">
            <Link href="/criar-organizacao">
              <Plus size={16} aria-hidden /> Nova organização
            </Link>
          </DropdownMenu.Item>
          {me.platformAdmin ? (
            <DropdownMenu.Item asChild className="menu-item">
              <Link href="/admin">Administração</Link>
            </DropdownMenu.Item>
          ) : null}
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item
            disabled={signOut.isPending}
            onSelect={() => signOut.mutate()}
            className="menu-item"
          >
            <LogOut size={16} aria-hidden /> Sair
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** No celular, dentro do menu "Mais". */
export function AccountPanel() {
  const { me, organization, change, signOut } = useAccount();
  return (
    <div className="flex flex-col gap-3">
      <Select
        label="Organização ativa"
        value={organization.id}
        disabled={change.isPending}
        options={me.organizations.map((option) => ({ value: option.id, label: option.name }))}
        onChange={(id) => id !== organization.id && change.mutate(id)}
      />
      <Link href="/criar-organizacao" className={buttonClass('secondary')}>
        <Plus size={16} aria-hidden /> Nova organização
      </Link>
      {me.platformAdmin ? (
        <Link href="/admin" className={buttonClass('secondary')}>
          Administração
        </Link>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[13px] text-text-muted">
          {me.user.name} · {roleLabels[organization.role]}
        </span>
        <Button variant="ghost" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
          <LogOut size={16} aria-hidden /> Sair
        </Button>
      </div>
    </div>
  );
}
