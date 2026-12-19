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
import { safePath, withReturn } from '@/lib/safe-path';
import { auth, authErrorMessage } from './api';
import { AuthShell, FormError } from './auth-shell';
import { GoogleButton } from './google-button';

const schema = z.object({
  name: z.string().trim().min(1, 'Informe seu nome.').max(80, 'Use no máximo 80 caracteres.'),
  email: z.string().trim().pipe(z.email('Informe um e-mail válido.')),
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Use pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`),
});

export function SignUpForm() {
  const params = useSearchParams();
  const destination = safePath(params.get('voltar'));
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', password: '' },
  });
  const signUp = useMutation({
    mutationFn: (values: z.output<typeof schema>) =>
      auth.signUp({ ...values, callbackURL: destination }),
  });
  const { errors } = form.formState;

  if (signUp.isSuccess) {
    return (
      <AuthShell title="Confirme seu e-mail">
        <p>
          Enviamos um link para <strong>{signUp.variables.email}</strong>. Abra-o para ativar a
          conta. Se não chegar, tente entrar: um novo link é enviado.
        </p>
        <Link href="/entrar" className="py-2 font-semibold text-accent-text">
          Ir para a entrada
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Criar conta" description="Leva menos de um minuto.">
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={form.handleSubmit((values) => signUp.mutate(values))}
      >
        <Field label="Seu nome" required error={errors.name?.message}>
          <Input
            autoComplete="name"
            aria-invalid={Boolean(errors.name)}
            {...form.register('name')}
          />
        </Field>
        <Field label="E-mail" required error={errors.email?.message}>
          <Input
            type="email"
            autoComplete="email"
            spellCheck={false}
            aria-invalid={Boolean(errors.email)}
            {...form.register('email')}
          />
        </Field>
        <Field
          label="Senha"
          required
          error={errors.password?.message}
          hint={`Pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`}
        >
          <Input
            type="password"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.password)}
            {...form.register('password')}
          />
        </Field>
        <FormError message={signUp.error ? authErrorMessage(signUp.error) : null} />
        <Button type="submit" variant="primary" disabled={signUp.isPending}>
          {signUp.isPending ? 'Criando…' : 'Criar conta'}
        </Button>
      </form>
      <GoogleButton callbackURL={destination} />
      <p className="text-[13px] text-text-muted">
        Já tem conta?{' '}
        <Link
          href={withReturn('/entrar', destination)}
          className="inline-block py-2 font-semibold text-accent-text"
        >
          Entrar
        </Link>
      </p>
    </AuthShell>
  );
}
