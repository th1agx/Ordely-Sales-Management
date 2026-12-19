'use client';

import { emailSenderInputSchema } from '@ordely/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Disclosure } from '@/components/ui/disclosure';
import { Field, Input } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { ApiError } from '@/lib/api';
import { settingsApi } from './api';
import { QueryState, Section } from './section';

const SENDER_KEY = ['email-sender'];

const messageOf = (error: Error) =>
  error instanceof ApiError ? (error.fields[0]?.message ?? error.message) : error.message;

/** O Gmail da loja, de onde saem os convites. Só o proprietário vê e muda. */
export function EmailSection() {
  const sender = useQuery({ queryKey: SENDER_KEY, queryFn: settingsApi.emailSender });
  return (
    <Section title="E-mail que envia" description="De onde saem as mensagens para os clientes.">
      {sender.data ? (
        sender.data.address ? (
          <Connected address={sender.data.address} />
        ) : (
          <Connect />
        )
      ) : (
        <QueryState error={sender.error} onRetry={() => sender.refetch()} />
      )}
    </Section>
  );
}

function useRefreshSender() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: SENDER_KEY });
}

function Connected({ address }: { address: string }) {
  const notify = useToast();
  const ask = useConfirm();
  const refresh = useRefreshSender();
  const disconnect = useMutation({
    mutationFn: settingsApi.disconnectEmail,
    onSuccess: async () => {
      await refresh();
      notify('Gmail desconectado.');
    },
  });
  return (
    <div className="flex flex-col items-start gap-3 pt-1 pb-4">
      <p>
        Os convites saem de <strong className="break-all">{address}</strong>.
      </p>
      <Button
        variant="danger"
        disabled={disconnect.isPending}
        onClick={async () => {
          const sure = await ask({
            title: 'Desconectar o Gmail?',
            text: 'Os convites voltam a sair pelo e-mail da Ordely.',
            confirm: 'Desconectar',
          });
          if (sure) disconnect.mutate();
        }}
      >
        Desconectar
      </Button>
      <FormError message={disconnect.error?.message} />
    </div>
  );
}

function Connect() {
  const notify = useToast();
  const refresh = useRefreshSender();
  const [address, setAddress] = useState('');
  const [appPassword, setAppPassword] = useState('');
  const [problem, setProblem] = useState<string>();
  const connect = useMutation({
    mutationFn: settingsApi.connectEmail,
    onSuccess: async () => {
      setAppPassword('');
      await refresh();
      notify('Gmail conectado. Enviamos uma mensagem de teste para ele.');
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    const checked = emailSenderInputSchema.safeParse({ address, appPassword });
    setProblem(checked.success ? undefined : checked.error.issues[0]?.message);
    if (checked.success) connect.mutate(checked.data);
  }
  return (
    <form noValidate className="flex flex-col gap-4 pt-1 pb-4" onSubmit={submit}>
      <p className="text-[13px] text-text-muted">
        Hoje os convites saem pelo e-mail da Ordely, com o nome da sua loja. Se preferir que saiam
        do seu Gmail, conecte-o aqui.
      </p>
      <Field label="E-mail do Gmail" required>
        <Input
          type="email"
          autoComplete="off"
          spellCheck={false}
          value={address}
          onChange={(event) => setAddress(event.target.value)}
        />
      </Field>
      <Field
        label="Senha de app"
        required
        hint="16 letras geradas pelo Google. Não é a senha da conta."
      >
        <Input
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={appPassword}
          onChange={(event) => setAppPassword(event.target.value)}
        />
      </Field>
      <Disclosure title="Como gerar a senha de app">
        <ol className="list-decimal space-y-1 pb-2 pl-5 text-[13px]">
          <li>Na conta Google, ative a verificação em duas etapas.</li>
          <li>
            Abra{' '}
            <a
              href="https://myaccount.google.com/apppasswords"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-accent-text underline"
            >
              Senhas de app
            </a>{' '}
            e crie uma com o nome “Ordely”.
          </li>
          <li>Copie as 16 letras e cole aqui.</li>
        </ol>
        <p className="pb-2 text-xs text-text-muted">
          Essa senha dá acesso à caixa de e-mail. A Ordely a guarda cifrada e só a usa para enviar.
          Para cancelar, apague-a na mesma página do Google.
        </p>
      </Disclosure>
      <FormError message={problem ?? (connect.error ? messageOf(connect.error) : undefined)} />
      <Button type="submit" className="self-start" disabled={connect.isPending}>
        {connect.isPending ? 'Conectando…' : 'Conectar Gmail'}
      </Button>
    </form>
  );
}
