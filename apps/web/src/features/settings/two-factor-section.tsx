'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { type TwoFactorSetup, auth, authErrorMessage } from '@/features/auth/api';
import { FormError } from '@/features/auth/auth-shell';
import { ME_KEY } from '@/features/session/use-me';
import { Section } from './section';

/**
 * Verificação em duas etapas (aplicativo autenticador). Ligar pede a senha e um código do
 * aplicativo; desligar e trocar os códigos de reserva pedem a senha.
 */
export function TwoFactorSection({ enabled }: { enabled: boolean }) {
  const notify = useToast();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [setup, setSetup] = useState<TwoFactorSetup>();
  const [codes, setCodes] = useState<string[]>();
  const [problem, setProblem] = useState<string>();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ME_KEY });

  const start = useMutation({
    mutationFn: () => auth.startTwoFactor(password),
    onSuccess: (result) => {
      setPassword('');
      setSetup(result);
    },
  });
  const confirm = useMutation({
    mutationFn: () => auth.confirmTwoFactor(code),
    onSuccess: async () => {
      setCodes(setup?.backupCodes);
      setSetup(undefined);
      setCode('');
      await refresh();
      notify('Verificação em duas etapas ligada.');
    },
  });
  const disable = useMutation({
    mutationFn: () => auth.disableTwoFactor(password),
    onSuccess: async () => {
      setPassword('');
      setCodes(undefined);
      await refresh();
      notify('Verificação em duas etapas desligada.');
    },
  });
  const renew = useMutation({
    mutationFn: () => auth.newBackupCodes(password),
    onSuccess: (result) => {
      setPassword('');
      setCodes(result);
      notify('Novos códigos de reserva gerados. Os anteriores não valem mais.');
    },
  });
  const failure = [start, confirm, disable, renew].find((mutation) => mutation.error)?.error;
  const busy = [start, confirm, disable, renew].some((mutation) => mutation.isPending);
  const message = problem ?? (failure ? authErrorMessage(failure) : undefined);

  function withPassword(action: () => void) {
    return (event: { preventDefault(): void }) => {
      event.preventDefault();
      const found = password ? undefined : 'Informe sua senha.';
      setProblem(found);
      if (!found) action();
    };
  }

  const passwordField = (
    <Field label="Sua senha" required>
      <Input
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
    </Field>
  );

  return (
    <Section title="Verificação em duas etapas" description="Um código do celular além da senha.">
      <div className="flex flex-col gap-4 pt-1 pb-4">
        {codes ? <BackupCodes codes={codes} onDone={() => setCodes(undefined)} /> : null}
        {setup ? (
          <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              const found = code.trim() ? undefined : 'Informe o código do aplicativo.';
              setProblem(found);
              if (!found) confirm.mutate();
            }}
          >
            <p className="text-[14px]">
              No aplicativo autenticador (Google Authenticator, Microsoft Authenticator, 1Password
              ou outro), leia o QR code ou digite a chave. Depois informe o código que aparecer.
            </p>
            <SetupKey uri={setup.totpURI} />
            <Field label="Código do aplicativo" required>
              <Input
                autoComplete="one-time-code"
                inputMode="numeric"
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            </Field>
            <FormError message={message} />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="primary" disabled={busy}>
                {confirm.isPending ? 'Conferindo…' : 'Confirmar e ligar'}
              </Button>
              <Button
                onClick={() => {
                  setSetup(undefined);
                  setCode('');
                  setProblem(undefined);
                  confirm.reset();
                }}
              >
                Cancelar
              </Button>
            </div>
          </form>
        ) : enabled ? (
          <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={withPassword(() => renew.mutate())}
          >
            <p className="text-[14px]">
              <span className="font-semibold">Ligada.</span> Entrar com e-mail e senha pede também o
              código do aplicativo autenticador.
            </p>
            {passwordField}
            <FormError message={message} />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>
                Gerar novos códigos de reserva
              </Button>
              <Button
                variant="danger"
                disabled={busy}
                onClick={withPassword(() => disable.mutate())}
              >
                Desligar
              </Button>
            </div>
          </form>
        ) : (
          <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={withPassword(() => start.mutate())}
          >
            <p className="text-[14px]">
              Além da senha, entrar passa a pedir um código do aplicativo autenticador no celular.
              Quem descobrir sua senha não entra sem ele.
            </p>
            {passwordField}
            <FormError message={message} />
            <Button type="submit" className="self-start" disabled={busy}>
              {start.isPending ? 'Preparando…' : 'Ligar'}
            </Button>
          </form>
        )}
      </div>
    </Section>
  );
}

/** O QR code e a chave para digitar; num celular, o link abre o aplicativo. */
function SetupKey({ uri }: { uri: string }) {
  const [image, setImage] = useState<string>();
  useEffect(() => {
    let current = true;
    void QRCode.toDataURL(uri, { margin: 1, width: 176 }).then((url) => {
      if (current) setImage(url);
    });
    return () => {
      current = false;
    };
  }, [uri]);
  const key = new URL(uri).searchParams.get('secret') ?? '';
  return (
    <div className="flex flex-wrap items-center gap-4">
      {image ? (
        // Imagem gerada no navegador (data URL): não passa pelo otimizador.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="QR code para o aplicativo autenticador" width={176} height={176} />
      ) : (
        <div className="size-44 rounded-md bg-surface-subtle" aria-hidden />
      )}
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-[13px] text-text-muted">Chave</span>
        <code className="font-mono text-[14px] break-words">{key.match(/.{1,4}/g)?.join(' ')}</code>
        <a href={uri} className="py-2 text-[13px] font-semibold text-accent-text">
          Abrir no aplicativo deste aparelho
        </a>
      </div>
    </div>
  );
}

/** Mostrados uma vez só: cada código entra uma vez, se o celular não estiver à mão. */
function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  return (
    <div className="flex flex-col gap-3 rounded-md border border-warning p-3">
      <p className="text-[14px]">
        <span className="font-semibold">Guarde estes códigos de reserva.</span> Cada um entra uma
        vez, se você perder o celular. Eles não aparecem de novo.
      </p>
      <ul className="grid grid-cols-2 gap-1 font-mono text-[14px]">
        {codes.map((value) => (
          <li key={value}>{value}</li>
        ))}
      </ul>
      <Button className="self-start" onClick={onDone}>
        Já guardei
      </Button>
    </div>
  );
}
