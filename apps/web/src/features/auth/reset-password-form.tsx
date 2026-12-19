'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { PASSWORD_MIN_LENGTH } from '@ordely/contracts';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { auth, authErrorMessage } from './api';
import { AuthShell, FormError } from './auth-shell';

const schema = z.object({
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Use pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`),
});

export function ResetPasswordForm() {
  const token = useSearchParams().get('token');
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { password: '' } });
  const reset = useMutation({
    mutationFn: ({ password }: z.output<typeof schema>) =>
      auth.resetPassword(token ?? '', password),
  });
  const error = form.formState.errors.password?.message;
  const link = 'py-2 font-semibold text-accent-text';

  if (!token) {
    return (
      <AuthShell title="Link inválido" description="Este link expirou ou já foi usado.">
        <Link href="/esqueci-senha" className={link}>
          Pedir um novo link
        </Link>
      </AuthShell>
    );
  }

  if (reset.isSuccess) {
    return (
      <AuthShell
        title="Senha alterada"
        description="Os outros aparelhos conectados foram desconectados."
      >
        <Link href="/entrar" className={link}>
          Entrar com a nova senha
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Nova senha">
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={form.handleSubmit((values) => reset.mutate(values))}
      >
        <Field
          label="Nova senha"
          required
          error={error}
          hint={`Pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`}
        >
          <Input
            type="password"
            autoComplete="new-password"
            aria-invalid={Boolean(error)}
            {...form.register('password')}
          />
        </Field>
        <FormError message={reset.error ? authErrorMessage(reset.error) : null} />
        <Button type="submit" variant="primary" disabled={reset.isPending}>
          {reset.isPending ? 'Salvando…' : 'Salvar nova senha'}
        </Button>
      </form>
    </AuthShell>
  );
}
