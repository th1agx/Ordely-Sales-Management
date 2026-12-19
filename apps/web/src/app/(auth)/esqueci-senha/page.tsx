'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { auth, authErrorMessage } from '@/features/auth/api';
import { AuthShell, FormError } from '@/features/auth/auth-shell';

const schema = z.object({ email: z.string().trim().pipe(z.email('Informe um e-mail válido.')) });

export default function ForgotPasswordPage() {
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { email: '' } });
  const request = useMutation({
    mutationFn: ({ email }: z.output<typeof schema>) => auth.requestPasswordReset(email),
  });
  const error = form.formState.errors.email?.message;

  return (
    <AuthShell
      title="Recuperar senha"
      back={{ href: '/entrar', label: 'a entrada' }}
      description="Enviamos um link para o seu e-mail."
    >
      {request.isSuccess ? (
        <p role="status">
          Se existir uma conta para <strong>{request.variables.email}</strong>, o link chegará em
          instantes.
        </p>
      ) : (
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={form.handleSubmit((values) => request.mutate(values))}
        >
          <Field required label="E-mail" error={error}>
            <Input
              type="email"
              autoComplete="email"
              spellCheck={false}
              aria-invalid={Boolean(error)}
              {...form.register('email')}
            />
          </Field>
          <FormError message={request.error ? authErrorMessage(request.error) : null} />
          <Button type="submit" variant="primary" disabled={request.isPending}>
            {request.isPending ? 'Enviando…' : 'Enviar link'}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
