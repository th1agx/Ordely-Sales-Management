'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { safePath, withReturn } from '@/lib/safe-path';
import { auth, authErrorMessage } from './api';
import { AuthShell, FormError } from './auth-shell';
import { GoogleButton } from './google-button';
import { LoginDelivery } from './login-workshop';

const schema = z.object({
  email: z.string().trim().pipe(z.email('Informe um e-mail válido.')),
  password: z.string().min(1, 'Informe sua senha.'),
});

export function SignInForm() {
  const router = useRouter();
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const destination = safePath(params.get('voltar'));
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });
  const startedAt = useRef(0);
  const signIn = useMutation({
    mutationFn: ({ email, password }: z.output<typeof schema>) =>
      auth.signIn(email, password, destination),
    onMutate: () => {
      startedAt.current = performance.now();
      setDelivered(false);
      setNavigationStarted(false);
    },
    onSuccess: () => queryClient.clear(),
  });
  const [delivered, setDelivered] = useState(false);
  const [navigationStarted, setNavigationStarted] = useState(false);
  const [navigating, startNavigation] = useTransition();
  const { reset: resetSignIn } = signIn;
  const [googlePending, setGooglePending] = useState(false);
  const submitButton = useRef<HTMLButtonElement>(null);
  const busy = signIn.isPending || signIn.isSuccess || googlePending;

  useEffect(() => {
    if (!signIn.isSuccess) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const travelRemaining = reduced ? 0 : Math.max(0, 740 - (performance.now() - startedAt.current));
    const delivery = window.setTimeout(() => setDelivered(true), travelRemaining);
    const navigation = window.setTimeout(
      () => {
        setNavigationStarted(true);
        startNavigation(() => router.replace(destination));
      },
      travelRemaining + (reduced ? 0 : 320),
    );

    return () => {
      window.clearTimeout(delivery);
      window.clearTimeout(navigation);
    };
  }, [destination, router, signIn.isSuccess, startNavigation]);

  useEffect(() => {
    if (!navigationStarted || navigating) return;
    resetSignIn();
  }, [navigationStarted, navigating, resetSignIn]);

  useEffect(() => {
    if (signIn.isError) submitButton.current?.focus();
  }, [signIn.isError]);

  const returnedError = params.get('error');
  const { errors } = form.formState;

  return (
    <>
      <AuthShell title="Entrar" description="Acesse sua conta para continuar." workshop inert={busy}>
        <FormError
          message={
            returnedError
              ? 'Não foi possível entrar com o Google. Se você já tem conta com este e-mail, entre com a senha.'
              : null
          }
        />
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={form.handleSubmit((values) => {
            if (!busy) signIn.mutate(values);
          })}
        >
          <Field label="E-mail" error={errors.email?.message}>
            <Input
              type="email"
              autoComplete="email"
              spellCheck={false}
              aria-invalid={Boolean(errors.email)}
              {...form.register('email')}
            />
          </Field>
          <Field label="Senha" error={errors.password?.message}>
            <Input
              type="password"
              autoComplete="current-password"
              aria-invalid={Boolean(errors.password)}
              {...form.register('password')}
            />
          </Field>
          <FormError message={signIn.error ? authErrorMessage(signIn.error) : null} />
          <Button ref={submitButton} type="submit" variant="primary" disabled={busy}>
            {signIn.isPending ? 'Entrando…' : 'Entrar'}
          </Button>
        </form>
        <GoogleButton callbackURL={destination} onPendingChange={setGooglePending} />
        <p className="flex flex-wrap justify-between gap-2 text-[13px]">
          <Link href="/esqueci-senha" className="py-2 font-semibold text-accent-text">
            Esqueci a senha
          </Link>
          <Link
            href={withReturn('/criar-conta', destination)}
            className="py-2 font-semibold text-accent-text"
          >
            Criar conta
          </Link>
        </p>
      </AuthShell>
      {busy ? <LoginDelivery delivered={delivered} /> : null}
    </>
  );
}
