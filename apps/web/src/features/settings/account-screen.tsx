'use client';

import { PASSWORD_MIN_LENGTH } from '@ordely/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Field, Input } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { auth, authErrorMessage } from '@/features/auth/api';
import { FormError } from '@/features/auth/auth-shell';
import { useSession } from '@/features/session/session-gate';
import { ME_KEY } from '@/features/session/use-me';
import { deviceName } from '@/lib/device';
import { formatDate } from '@/lib/format';
import { QueryState, SaveRow, Section } from './section';
import { SettingsLayout } from './settings-layout';
import { TwoFactorSection } from './two-factor-section';

const DEVICES_KEY = ['devices'];

export function AccountScreen() {
  const { me } = useSession();
  return (
    <SettingsLayout>
      <Name />
      <Password />
      <TwoFactorSection enabled={me.user.twoFactorEnabled} />
      <Devices />
      <DeleteAccount />
    </SettingsLayout>
  );
}

function Name() {
  const { me } = useSession();
  const notify = useToast();
  const queryClient = useQueryClient();
  const [name, setName] = useState(me.user.name);
  const [problem, setProblem] = useState<string>();
  const save = useMutation({
    mutationFn: auth.updateName,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ME_KEY });
      notify('Nome atualizado.');
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    const found = !name.trim()
      ? 'Informe seu nome.'
      : name.trim().length > 80
        ? 'Use no máximo 80 caracteres.'
        : undefined;
    setProblem(found);
    if (!found) save.mutate(name.trim());
  }
  return (
    <Section title="Seus dados" description="Como você aparece no histórico da loja.">
      <form noValidate className="flex flex-col gap-4 pt-1 pb-4" onSubmit={submit}>
        <Field label="Seu nome" required>
          <Input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="E-mail">
          <Input readOnly value={me.user.email} />
        </Field>
        <FormError message={problem ?? (save.error ? authErrorMessage(save.error) : undefined)} />
        <SaveRow
          label="Salvar nome"
          dirty={name.trim() !== me.user.name}
          pending={save.isPending}
          saved={save.isSuccess}
        />
      </form>
    </Section>
  );
}

function Password() {
  const notify = useToast();
  const queryClient = useQueryClient();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [problem, setProblem] = useState<string>();
  const save = useMutation({
    mutationFn: () => auth.changePassword(current, next),
    onSuccess: async () => {
      setCurrent('');
      setNext('');
      await queryClient.invalidateQueries({ queryKey: DEVICES_KEY });
      notify('Senha trocada. Os outros aparelhos saíram da conta.');
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    const found = !current
      ? 'Informe a senha atual.'
      : next.length < PASSWORD_MIN_LENGTH
        ? `A nova senha precisa de pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`
        : undefined;
    setProblem(found);
    if (!found) save.mutate();
  }
  return (
    <Section title="Senha" description="Trocar a senha desconecta os outros aparelhos.">
      <form noValidate className="flex flex-col gap-4 pt-1 pb-4" onSubmit={submit}>
        <Field label="Senha atual" required>
          <Input
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
          />
        </Field>
        <Field label="Nova senha" required hint={`Pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`}>
          <Input
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
          />
        </Field>
        <FormError message={problem ?? (save.error ? authErrorMessage(save.error) : undefined)} />
        <Button type="submit" className="self-start" disabled={save.isPending}>
          {save.isPending ? 'Trocando…' : 'Trocar senha'}
        </Button>
      </form>
    </Section>
  );
}

function Devices() {
  const notify = useToast();
  const ask = useConfirm();
  const queryClient = useQueryClient();
  const devices = useQuery({ queryKey: DEVICES_KEY, queryFn: auth.devices, staleTime: 0 });
  const here = useQuery({ queryKey: ['current-device'], queryFn: auth.currentDevice });
  const refresh = () => queryClient.invalidateQueries({ queryKey: DEVICES_KEY });
  const end = useMutation({
    mutationFn: auth.endDevice,
    onSuccess: async () => {
      await refresh();
      notify('Aparelho desconectado.');
    },
    onError: (error) => notify(authErrorMessage(error), 'error'),
  });
  const endOthers = useMutation({
    mutationFn: auth.endOtherDevices,
    onSuccess: async () => {
      await refresh();
      notify('Os outros aparelhos saíram da conta.');
    },
    onError: (error) => notify(authErrorMessage(error), 'error'),
  });
  const token = here.data?.session.token;
  // Este aparelho primeiro; depois os usados há menos tempo.
  const sorted = devices.data?.toSorted(
    (a, b) =>
      Number(b.token === token) - Number(a.token === token) ||
      b.updatedAt.getTime() - a.updatedAt.getTime(),
  );

  return (
    <Section
      title="Aparelhos conectados"
      count={sorted?.length}
      description="Onde a sua conta está aberta agora."
    >
      {sorted && token ? (
        <>
          <ul className="row-list">
            {sorted.map((device) => (
              <li key={device.token} className="flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {deviceName(device.userAgent)}
                  </span>
                  <span className="block text-xs text-text-muted">
                    {device.token === token
                      ? 'Este aparelho'
                      : `Usado ${formatDate(device.updatedAt, new Date())}`}
                  </span>
                </span>
                {device.token === token ? null : (
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={end.isPending}
                    onClick={() => end.mutate(device.token)}
                  >
                    Desconectar
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {sorted.length > 1 ? (
            <Button
              className="my-3"
              disabled={endOthers.isPending}
              onClick={async () => {
                const sure = await ask({
                  title: 'Sair dos outros aparelhos?',
                  confirm: 'Desconectar os outros',
                });
                if (sure) endOthers.mutate();
              }}
            >
              Desconectar os outros
            </Button>
          ) : null}
        </>
      ) : (
        <QueryState
          error={devices.error ?? here.error}
          onRetry={() => {
            void devices.refetch();
            void here.refetch();
          }}
        />
      )}
    </Section>
  );
}

/** Exclusão da própria conta (LGPD): o pedido manda um link ao e-mail, e só o link apaga. */
function DeleteAccount() {
  const { me } = useSession();
  const ask = useConfirm();
  const request = useMutation({ mutationFn: auth.requestAccountDeletion });
  return (
    <Section title="Excluir conta" description="Remove o seu acesso. Não há como desfazer.">
      <div className="flex flex-col gap-3 pt-1 pb-4">
        <p className="text-[14px]">
          Apaga seu nome, e-mail, senha e acessos, e você sai de todas as lojas. Os pedidos e
          pagamentos que você registrou continuam com as lojas.
        </p>
        {request.isSuccess ? (
          <p role="status" className="text-[14px] font-semibold">
            Enviamos um link para {me.user.email}. A conta só é excluída quando você abrir o link
            neste aparelho, em até 1 hora.
          </p>
        ) : (
          <>
            <FormError message={request.error ? authErrorMessage(request.error) : null} />
            <Button
              variant="danger"
              className="self-start"
              disabled={request.isPending}
              onClick={async () => {
                const sure = await ask({
                  title: 'Excluir sua conta?',
                  text: 'Vamos mandar um link ao seu e-mail. Depois de abrir o link, não há como desfazer.',
                  confirm: 'Enviar o link',
                });
                if (sure) request.mutate();
              }}
            >
              Excluir minha conta
            </Button>
          </>
        )}
      </div>
    </Section>
  );
}
