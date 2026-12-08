'use client';

import { type PaymentProvidersDto, infinitePayInputSchema } from '@ordely/contracts';
import type { PaymentProvider } from '@ordely/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Field, Input } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { ApiError } from '@/lib/api';
import { byProvider, paymentsApi, providerNames } from './payments-api';
import { QueryState, Section } from './section';

const KEY = ['payment-providers'];

const messageOf = (error: Error) =>
  error instanceof ApiError ? (error.fields[0]?.message ?? error.message) : error.message;

/** O que volta do Mercado Pago na URL, depois da autorização. */
const RETURN_MESSAGES: Record<string, [string, 'error' | undefined]> = {
  conectado: ['Mercado Pago conectado.', undefined],
  erro: ['Não foi possível conectar o Mercado Pago. Tente de novo.', 'error'],
  expirado: ['A autorização demorou demais. Tente de novo.', 'error'],
};

/**
 * As contas em que a loja recebe pelo link de pagamento. Só o Proprietário vê: é para onde vai
 * o dinheiro. O dinheiro cai direto na conta da loja; a Ordely não passa por ele.
 */
export function PaymentsSection() {
  const providers = useQuery({ queryKey: KEY, queryFn: paymentsApi.providers });
  useMercadoPagoReturn();
  return (
    <Section title="Recebimento por link" description="Como o cliente paga pelo link do pedido.">
      <p className="pb-3 text-[13px] text-text-muted">
        Conecte a conta em que você recebe. O cliente paga na página do provedor e o dinheiro cai
        direto na sua conta. Com Mercado Pago e InfinitePay, o pedido recebe a baixa sozinho.
      </p>
      {providers.data ? (
        <Accounts view={providers.data} />
      ) : (
        <QueryState error={providers.error} onRetry={() => providers.refetch()} />
      )}
    </Section>
  );
}

function useMercadoPagoReturn() {
  const notify = useToast();
  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get('mercadopago');
    const message = result ? RETURN_MESSAGES[result] : undefined;
    if (!message) return;
    notify(message[0], message[1]);
    // Tira o aviso da URL, para não repetir ao recarregar.
    window.history.replaceState(null, '', window.location.pathname);
  }, [notify]);
}

function Accounts({ view }: { view: PaymentProvidersDto }) {
  const notify = useToast();
  const ask = useConfirm();
  const queryClient = useQueryClient();
  const save = (next: PaymentProvidersDto) => queryClient.setQueryData(KEY, next);
  const activate = useMutation({
    mutationFn: paymentsApi.setActive,
    onSuccess: (next) => {
      save(next);
      notify(`Os links novos recebem ${byProvider(next.active ?? 'infinitepay')}.`);
    },
    onError: (error) => notify(messageOf(error), 'error'),
  });
  const disconnect = useMutation({
    mutationFn: paymentsApi.disconnect,
    onSuccess: (next, provider) => {
      save(next);
      notify(`${providerNames[provider]} desconectado.`);
    },
    onError: (error) => notify(messageOf(error), 'error'),
  });
  const several =
    [view.mercadopago, view.infinitepay, view.ton].filter((account) => account.connected).length >
    1;

  const actions = (provider: PaymentProvider) => (
    <div className="flex flex-wrap gap-2">
      {several && view.active !== provider ? (
        <Button size="sm" disabled={activate.isPending} onClick={() => activate.mutate(provider)}>
          Usar nos links novos
        </Button>
      ) : null}
      <Button
        size="sm"
        variant="danger"
        disabled={disconnect.isPending}
        onClick={async () => {
          const sure = await ask({
            title: `Desconectar ${providerNames[provider]}?`,
            text: 'Os links já enviados por essa conta param de aceitar pagamento. O que já foi recebido continua nos pedidos.',
            confirm: 'Desconectar',
          });
          if (sure) disconnect.mutate(provider);
        }}
      >
        Desconectar
      </Button>
    </div>
  );

  return (
    <ul className="divide-y divide-border border-y border-border">
      <li className="flex flex-col gap-2 py-3">
        <Title name="Mercado Pago" active={view.active === 'mercadopago' && several} />
        {view.mercadopago.connected ? (
          <>
            <p className="text-[13px] text-text-muted">
              Conta <span className="font-mono">{view.mercadopago.account}</span> conectada.
            </p>
            {actions('mercadopago')}
          </>
        ) : view.mercadopago.available ? (
          <ConnectMercadoPago />
        ) : (
          <p className="text-[13px] text-text-muted">
            Em breve. Enquanto isso, a InfinitePay já funciona.
          </p>
        )}
      </li>
      <li className="flex flex-col gap-2 py-3">
        <Title name="InfinitePay" active={view.active === 'infinitepay' && several} />
        {view.infinitepay.connected ? (
          <>
            <p className="text-[13px] text-text-muted">
              InfiniteTag <span className="font-mono">${view.infinitepay.handle}</span>.
            </p>
            {actions('infinitepay')}
          </>
        ) : (
          <ConnectInfinitePay onConnected={save} />
        )}
      </li>
      <li className="flex flex-col gap-2 py-3">
        <Title name="Ton" active={view.active === 'ton' && several} />
        {view.ton.connected ? (
          <>
            <p className="text-[13px] text-text-muted">
              Em cada pedido, cole o link criado no app do Ton. Quando o dinheiro cair, registre o
              pagamento no pedido.
            </p>
            {actions('ton')}
          </>
        ) : (
          <ConnectTon onConnected={save} />
        )}
      </li>
    </ul>
  );
}

function Title({ name, active }: { name: string; active: boolean }) {
  return (
    <p className="font-semibold">
      {name}
      {active ? (
        <span className="ml-2 text-[13px] font-normal text-text-muted">· links novos</span>
      ) : null}
    </p>
  );
}

function ConnectMercadoPago() {
  const authorize = useMutation({
    mutationFn: paymentsApi.authorizeMercadoPago,
    // O Mercado Pago pede o login e a permissão, e volta para as configurações.
    onSuccess: ({ url }) => window.location.assign(url),
  });
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-[13px] text-text-muted">
        Você entra no Mercado Pago e autoriza a Ordely a criar cobranças na sua conta.
      </p>
      <Button size="sm" disabled={authorize.isPending} onClick={() => authorize.mutate()}>
        {authorize.isPending ? 'Abrindo o Mercado Pago…' : 'Conectar Mercado Pago'}
      </Button>
      <FormError message={authorize.error ? messageOf(authorize.error) : undefined} />
    </div>
  );
}

function ConnectInfinitePay({ onConnected }: { onConnected: (view: PaymentProvidersDto) => void }) {
  const notify = useToast();
  const [handle, setHandle] = useState('');
  const [problem, setProblem] = useState<string>();
  const connect = useMutation({
    mutationFn: paymentsApi.connectInfinitePay,
    onSuccess: (view) => {
      onConnected(view);
      notify('InfinitePay conectada.');
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    const checked = infinitePayInputSchema.safeParse({ handle });
    setProblem(checked.success ? undefined : checked.error.issues[0]?.message);
    if (checked.success) connect.mutate(checked.data);
  }
  return (
    <form noValidate className="flex flex-col items-start gap-3" onSubmit={submit}>
      <p className="text-[13px] text-text-muted">
        No app da InfinitePay, ative o checkout integrado em Configurações do Checkout. Depois,
        informe a sua InfiniteTag.
      </p>
      <Field label="InfiniteTag" hint="Como aparece no app, com ou sem o $.">
        <Input
          autoComplete="off"
          spellCheck={false}
          placeholder="$minhaloja"
          value={handle}
          onChange={(event) => setHandle(event.target.value)}
        />
      </Field>
      <FormError message={problem ?? (connect.error ? messageOf(connect.error) : undefined)} />
      <Button size="sm" type="submit" disabled={connect.isPending}>
        Conectar InfinitePay
      </Button>
    </form>
  );
}

function ConnectTon({ onConnected }: { onConnected: (view: PaymentProvidersDto) => void }) {
  const notify = useToast();
  const connect = useMutation({
    mutationFn: paymentsApi.connectTon,
    onSuccess: (view) => {
      onConnected(view);
      notify('Ton conectado.');
    },
  });
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-[13px] text-text-muted">
        O Ton não permite criar a cobrança nem avisar a Ordely. Você cria o link no app do Ton, cola
        no pedido e registra o pagamento quando o dinheiro cair.
      </p>
      <Button size="sm" disabled={connect.isPending} onClick={() => connect.mutate()}>
        Usar o Ton
      </Button>
      <FormError message={connect.error ? messageOf(connect.error) : undefined} />
    </div>
  );
}
