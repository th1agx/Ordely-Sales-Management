'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  type OrganizationDto,
  type OrganizationInput,
  organizationInputSchema,
} from '@ordely/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Field, Input } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { ME_KEY } from '@/features/session/use-me';
import { settingsApi } from './api';
import { OrganizationFields } from './organization-fields';
import { QueryState, SaveRow, Section } from './section';

export function OrganizationSection() {
  const organization = useQuery({
    queryKey: ['organization'],
    queryFn: settingsApi.organization,
  });
  return (
    <Section title="Organização" description="Nome, moeda de venda e o código dos produtos.">
      {organization.data ? (
        <OrganizationForm organization={organization.data} />
      ) : (
        <QueryState error={organization.error} onRetry={() => organization.refetch()} />
      )}
    </Section>
  );
}

function OrganizationForm({ organization }: { organization: OrganizationDto }) {
  const queryClient = useQueryClient();
  const notify = useToast();
  const form = useForm<OrganizationInput>({
    resolver: zodResolver(organizationInputSchema),
    values: {
      name: organization.name,
      baseCurrency: organization.baseCurrency,
      skuPrefix: organization.skuPrefix,
    },
  });
  const save = useMutation({
    mutationFn: settingsApi.updateOrganization,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['organization'] }),
        queryClient.invalidateQueries({ queryKey: ME_KEY }),
      ]);
      notify('Organização atualizada.');
    },
  });
  return (
    <form
      noValidate
      className="grid items-start gap-4 pt-2 md:grid-cols-2"
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
    >
      <OrganizationFields form={form} />
      <Field
        label="Prefixo do SKU"
        required
        error={form.formState.errors.skuPrefix?.message}
        hint="Vale para os produtos novos. Com “P”, os códigos são P01, P02…"
      >
        <Input
          autoComplete="off"
          spellCheck={false}
          maxLength={6}
          className="font-mono"
          {...form.register('skuPrefix')}
        />
      </Field>
      <div className="flex flex-col gap-4 md:col-span-2">
        <FormError message={save.error?.message} />
        <SaveRow
          label="Salvar alterações"
          dirty={form.formState.isDirty}
          pending={save.isPending}
          saved={save.isSuccess}
        />
      </div>
    </form>
  );
}
