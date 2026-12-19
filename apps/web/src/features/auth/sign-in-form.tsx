'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useEffect, useRef, useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { safePath, withReturn } from '@/lib/safe-path';
import { auth, authErrorMessage, needsSecondFactor } from './api';
import { AuthShell, FormError } from './auth-shell';
import { GoogleButton } from './google-button';
import { LoginDelivery } from './login-workshop';
import { PasswordField } from './password-field';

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
  const [secondStep, setSecondStep] = useState(false);
  const enter = () => {
    queryClient.clear();
    router.replace(destination);
  };
  const startedAt = useRef(0);
  const signIn = useMutation({
    mutationFn: ({ email, password }: z.output<typeof schema>) =>
      auth.signIn(email, password, destination),
    onMutate: () => {
      setDelivered(false);
      setNavigationStarted(false);
    },
    onSuccess: (response) => {
      // Com a verificação em duas etapas, a sessão só existe depois do código: sem a entrega.
      if (needsSecondFactor(response)) setSecondStep(true);
      else queryClient.clear();
    },
  });
  const [delivered, setDelivered] = useState(false);
  const [navigationStarted, setNavigationStarted] = useState(false);
  const [navigating, startNavigation] = useTransition();
  const { reset: resetSignIn } = signIn;
  const [googlePending, setGooglePending] = useState(false);
  const submitButton = useRef<HTMLButtonElement>(null);
  const signedIn = signIn.isSuccess && !secondStep;
  const busy = signIn.isPending || signedIn || googlePending;

  // A caixa da entrega leva cerca de 740 ms até a porta; a navegação começa depois dela.
  useEffect(() => {
    if (!signedIn) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const travelRemaining = reduced
      ? 0
      : Math.max(0, 740 - (performance.now() - startedAt.current));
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
  }, [destination, router, signedIn, startNavigation]);

  useEffect(() => {
    if (!navigationStarted || navigating) return;
    resetSignIn();
  }, [navigationStarted, navigating, resetSignIn]);

  useEffect(() => {
    if (signIn.isError) submitButton.current?.focus();
  }, [signIn.isError]);

  const returnedError = params.get('error');
  const { errors } = form.formState;

  if (secondStep) {
    return (
      <SecondFactor
        onDone={enter}
        onRestart={() => {
          signIn.reset();
          form.resetField('password');
          setSecondStep(false);
        }}
      />
    );
  }

  return (
    <>
      <AuthShell title="Entrar" description="Acesse sua conta para continuar." inert={busy}>
        {params.get('conta') === 'excluida' ? (
          <p role="status" className="text-[14px] font-semibold">
            Sua conta foi excluída.
          </p>
        ) : null}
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
          onSubmit={(event) => {
            // A entrega conta o tempo desde o envio, para a caixa nunca chegar antes da hora.
            startedAt.current = performance.now();
            return form.handleSubmit((values) => {
              if (!busy) signIn.mutate(values);
            })(event);
          }}
        >
          <Field label="E-mail" required error={errors.email?.message}>
            <Input
              type="email"
              autoComplete="email"
              spellCheck={false}
              aria-invalid={Boolean(errors.email)}
              {...form.register('email')}
            />
          </Field>
          <PasswordField
            label="Senha"
            error={errors.password?.message}
            autoComplete="current-password"
            aria-invalid={Boolean(errors.password)}
            aside={
              <Link
                href="/esqueci-senha"
                className="inline-block py-2 text-[13px] font-medium text-accent-text hover:text-text"
              >
                Esqueci a senha
              </Link>
            }
            {...form.register('password')}
          />
          <FormError message={signIn.error ? authErrorMessage(signIn.error) : null} />
          <Button ref={submitButton} type="submit" variant="primary" disabled={busy}>
            {signIn.isPending ? 'Entrando…' : 'Entrar'}
          </Button>
        </form>
        <GoogleButton callbackURL={destination} onPendingChange={setGooglePending} />
        <p className="text-center text-[14px] text-text-muted">
          Ainda não tem conta?{' '}
          <Link
            href={withReturn('/criar-conta', destination)}
            className="inline-block py-2 font-semibold text-accent-text hover:text-text"
          >
            Criar conta
          </Link>
        </p>
      </AuthShell>
      {busy ? <LoginDelivery delivered={delivered} /> : null}
    </>
  );
}

/** Segundo passo para quem ligou a verificação em duas etapas: o código vale por 10 minutos. */
function SecondFactor({ onDone, onRestart }: { onDone: () => void; onRestart: () => void }) {
  const [backup, setBackup] = useState(false);
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string>();
  const verify = useMutation({
    mutationFn: () => auth.verifySecondFactor(code, backup),
    onSuccess: onDone,
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    const found = code.trim() ? undefined : 'Informe o código.';
    setProblem(found);
    if (!found) verify.mutate();
  }
  return (
    <AuthShell
      title="Verificação em duas etapas"
      description={
        backup
          ? 'Use um dos códigos de reserva que você guardou. Cada um vale uma vez.'
          : 'Abra o aplicativo autenticador e digite o código de 6 dígitos da Ordely.'
      }
    >
      <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
        <Field label={backup ? 'Código de reserva' : 'Código do aplicativo'} required>
          <Input
            // A chave troca o campo ao alternar o tipo de código, limpando o preenchimento.
            key={backup ? 'backup' : 'totp'}
            autoComplete="one-time-code"
            inputMode={backup ? 'text' : 'numeric'}
            spellCheck={false}
            value={code}
            aria-invalid={Boolean(problem ?? verify.error)}
            onChange={(event) => setCode(event.target.value)}
          />
        </Field>
        <FormError
          message={problem ?? (verify.error ? authErrorMessage(verify.error) : undefined)}
        />
        <Button type="submit" variant="primary" disabled={verify.isPending}>
          {verify.isPending ? 'Conferindo…' : 'Entrar'}
        </Button>
      </form>
      <p className="flex flex-wrap justify-between gap-2 text-[13px]">
        <button
          type="button"
          className="py-2 font-semibold text-accent-text"
          onClick={() => {
            setBackup(!backup);
            setCode('');
            setProblem(undefined);
            verify.reset();
          }}
        >
          {backup ? 'Usar o aplicativo' : 'Usar um código de reserva'}
        </button>
        <button type="button" className="py-2 font-semibold text-accent-text" onClick={onRestart}>
          Voltar
        </button>
      </p>
    </AuthShell>
  );
}
