'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type OrganizationInput, organizationInputSchema } from '@ordely/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { AuthShell, FormError } from '@/features/auth/auth-shell';
import { useMe } from '@/features/session/use-me';
import { OrganizationFields } from '@/features/settings/organization-fields';
import { ApiError, api } from '@/lib/api';

export default function NewOrganizationPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const me = useMe();
  const form = useForm<OrganizationInput>({
    resolver: zodResolver(organizationInputSchema),
    defaultValues: { name: '', baseCurrency: 'BRL' },
  });
  const create = useMutation({
    mutationFn: (input: OrganizationInput) => api.post('/organizations', input),
    onSuccess: async () => {
      await queryClient.resetQueries();
      router.replace('/');
    },
  });
  const signedOut = me.error instanceof ApiError && me.error.status === 401;

  useEffect(() => {
    if (signedOut) router.replace('/entrar?voltar=/criar-organizacao');
  }, [signedOut, router]);

  return (
    <AuthShell
      title="Sua organização"
      back={
        me.data?.activeOrganizationId
          ? { href: '/', label: 'o painel' }
          : me.data?.platformAdmin
            ? { href: '/admin', label: 'o console' }
            : undefined
      }
      description="É o seu negócio na Ordely: clientes, pedidos e compras ficam nela."
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={form.handleSubmit((values) => create.mutate(values))}
      >
        <OrganizationFields form={form} />
        <FormError message={create.error?.message} />
        <Button type="submit" variant="primary" disabled={create.isPending || !me.data}>
          {create.isPending ? 'Criando…' : 'Criar organização'}
        </Button>
      </form>
    </AuthShell>
  );
}
