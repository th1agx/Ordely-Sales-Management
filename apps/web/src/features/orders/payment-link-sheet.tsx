'use client';

import type { OrderDto, PaymentLinkDto } from '@ordely/contracts';
import { MIN_LINK_AMOUNT_MINOR, type PaymentProvider, tonLinkUrl } from '@ordely/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { Button, buttonClass } from '@/components/ui/button';
import { ChoiceGroup } from '@/components/ui/choice';
import { useConfirm } from '@/components/ui/confirm';
import { Field, Input } from '@/components/ui/field';
import { SectionSkeleton } from '@/components/ui/loading';
import { MoneyInput } from '@/components/ui/money-input';
import { Sheet } from '@/components/ui/sheet';
import { StatusDot } from '@/components/ui/status-indicator';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { byProvider, paymentsApi } from '@/features/settings/payments-api';
import { useSession } from '@/features/session/session-gate';
import { ApiError } from '@/lib/api';
import { amountIn, asCurrency, balanceOf, usdRateText, withUsd } from './labels';
import { depositOptions, linkDisplay, paymentLinkText } from './payment-link';
import { whatsappUrl } from './share';
import { DollarRate, useUsd, useUsdRate } from './usd';

const linkKey = (orderId: string) => ['payment-link', orderId];

type Charge = 'balance' | 'deposit';
const CHARGES = [
  { value: 'balance', label: 'Saldo inteiro' },
  { value: 'deposit', label: 'Um sinal' },
] as const;

/**
 * Cria, copia e envia o link de pagamento do pedido (PRODUCT §6.15). O cliente paga na página do
 * provedor e o pagamento entra no pedido sozinho; no Ton, a loja cola o link e dá a baixa à mão.
 */
export function PaymentLinkSheet({ order, onClose }: { order: OrderDto; onClose: () => void }) {
  const current = useQuery({
    queryKey: linkKey(order.id),
    queryFn: () => paymentsApi.link(order.id),
  });
  return (
    <Sheet
      open
      title="Link de pagamento"
      description={`Pedido #${order.number} · ${order.customer.name}`}
      onClose={onClose}
    >
      {current.data ? (
        current.data.link ? (
          <Existing order={order} link={current.data.link} provider={current.data.provider} />
        ) : (
          <Create order={order} provider={current.data.provider} />
        )
      ) : current.error ? (
        <FormError message={current.error.message} />
      ) : (
        <SectionSkeleton />
      )}
    </Sheet>
  );
}

/** O valor em destaque, no alto da folha. */
function Amount({
  label,
  value,
  usd,
  note,
}: {
  label: string;
  value: string;
  usd: string | null;
  note: string;
}) {
  return (
    <div className="rounded-lg border border-accent/25 bg-accent-subtle px-4 py-4">
      <p className="text-[12px] font-medium uppercase tracking-[0.06em] text-accent-text">
        {label}
      </p>
      <p className="mt-1 text-[30px] font-semibold leading-tight tracking-tight tabular-nums">
        {value}
      </p>
      {usd ? <p className="text-[14px] text-text-muted tabular-nums">{usd}</p> : null}
      <p className="mt-1 text-[13px] text-text-muted">{note}</p>
    </div>
  );
}

function Create({ order, provider }: { order: OrderDto; provider: PaymentProvider | null }) {
  const ton = provider === 'ton';
  const [externalUrl, setExternalUrl] = useState('');
  const [tried, setTried] = useState(false);
  const balance = balanceOf(order);
  const [charge, setCharge] = useState<Charge>('balance');
  const [deposit, setDeposit] = useState(() => depositOptions(balance)[1]?.amount ?? balance);
  const queryClient = useQueryClient();
  const { can } = useSession();
  const amount = amountIn(order.currency);
  const value = charge === 'balance' ? balance : deposit;
  const usd = useUsd(order.currency);
  const create = useMutation({
    mutationFn: () =>
      paymentsApi.createLink(order.id, {
        amountMinor: value === balance ? null : String(value),
        ...(ton ? { externalUrl } : {}),
      }),
    onSuccess: (saved) => queryClient.setQueryData(linkKey(order.id), saved),
  });
  const invalid = value < MIN_LINK_AMOUNT_MINOR || value > balance;
  const badUrl = ton && !tonLinkUrl(externalUrl);
  const missing =
    create.error instanceof ApiError && create.error.code === 'PAYMENT_PROVIDER_MISSING';

  if (missing) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-lg border border-border p-4">
        <p className="font-semibold">Falta conectar onde a loja recebe</p>
        <p className="text-text-muted">
          O dinheiro do link cai direto na conta do Mercado Pago, da InfinitePay ou do Ton da loja.
        </p>
        {can('organization.own') ? (
          <Link href="/configuracoes?area=integracoes" className={buttonClass('primary')}>
            Conectar nas configurações
          </Link>
        ) : (
          <p className="text-text-muted">Peça ao proprietário da loja para conectar.</p>
        )}
      </div>
    );
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!invalid && !badUrl) create.mutate();
      }}
    >
      <Amount
        label="O cliente vai pagar"
        value={amount(value)}
        usd={usd(value)}
        note={
          charge === 'balance'
            ? `Todo o saldo do pedido${ton ? '' : ', com Pix ou cartão'}.`
            : `Sinal de ${amount(value)}; o resto fica no saldo de ${withUsd(amount(balance), usd(balance))}.`
        }
      />
      <DollarRate currency={order.currency} />
      <ChoiceGroup label="Cobrar" value={charge} options={CHARGES} onChange={setCharge} />
      {charge === 'deposit' ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Sugestões de sinal">
            {depositOptions(balance).map((option) => (
              <button
                key={option.label}
                type="button"
                aria-pressed={deposit === option.amount}
                onClick={() => setDeposit(option.amount)}
                className={`h-9 rounded-full border px-3.5 text-[13px] font-medium transition-colors ${
                  deposit === option.amount
                    ? 'border-accent bg-accent text-on-accent'
                    : 'border-border-strong text-text hover:bg-surface-subtle'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <Field
            label="Valor do sinal"
            required
            hint={`De ${amount(MIN_LINK_AMOUNT_MINOR)} até ${amount(balance)}.`}
          >
            <MoneyInput
              label="Valor do sinal"
              currency={asCurrency(order.currency)}
              value={deposit}
              onChange={setDeposit}
            />
          </Field>
        </div>
      ) : null}
      {ton ? (
        <Field
          label="Link do Ton"
          required
          hint={`Crie no app do Ton um link de ${amount(value)} e cole aqui.`}
        >
          <Input
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://"
            value={externalUrl}
            onChange={(event) => setExternalUrl(event.target.value)}
          />
        </Field>
      ) : null}
      <FormError
        message={
          invalid
            ? `O valor precisa ser de ${amount(MIN_LINK_AMOUNT_MINOR)} até ${amount(balance)}.`
            : tried && badUrl
              ? 'Cole o link de pagamento criado no app do Ton.'
              : (create.error?.message ?? undefined)
        }
      />
      <Button type="submit" variant="primary" className="w-full" disabled={create.isPending}>
        {create.isPending ? 'Gerando o link…' : 'Gerar link'}
      </Button>
      <p className="text-center text-[12px] text-text-muted">
        {ton
          ? 'No Ton não há baixa automática: registre o pagamento no pedido quando o dinheiro cair.'
          : 'O pagamento entra no pedido sozinho, assim que o provedor confirmar.'}
      </p>
    </form>
  );
}

function Existing({
  order,
  link,
  provider,
}: {
  order: OrderDto;
  link: PaymentLinkDto;
  provider: PaymentProvider | null;
}) {
  const notify = useToast();
  const ask = useConfirm();
  const queryClient = useQueryClient();
  const { organization } = useSession();
  const amount = amountIn(order.currency);
  const phone = order.customer.whatsapp ?? order.customer.phone;
  const usd = useUsd(order.currency);
  const charged = link.amountMinor ?? String(balanceOf(order));
  const dollars = usd(charged);
  const rate = usdRateText(order.currency, useUsdRate());
  const text = paymentLinkText(
    order,
    organization,
    link,
    dollars && rate ? `${dollars}, com ${rate}` : dollars,
  );
  const revoke = useMutation({
    mutationFn: () => paymentsApi.revokeLink(order.id),
    onSuccess: () => {
      queryClient.setQueryData(linkKey(order.id), { link: null, provider });
      notify('Link desativado.');
    },
    onError: (error) => notify(error.message, 'error'),
  });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link.url);
      notify('Link copiado.');
    } catch {
      notify('Não foi possível copiar. Selecione o endereço e copie.', 'error');
    }
  };
  const created = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(link.createdAt));

  return (
    <div className="flex flex-col gap-4">
      <Amount
        label={
          link.provider === 'ton'
            ? 'Valor do link'
            : link.amountMinor
              ? 'Sinal pelo link'
              : 'Saldo pelo link'
        }
        value={amount(charged)}
        usd={usd(charged)}
        note={
          link.provider === 'ton'
            ? 'Pelo Ton. Registre o pagamento no pedido quando o dinheiro cair.'
            : `Pix ou cartão, ${byProvider(link.provider)}.`
        }
      />

      <DollarRate currency={order.currency} />

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-[13px]">
          <StatusDot tone="success" />
          <span className="font-medium">Ativo</span>
          <span className="text-text-muted">
            · {created}
            {link.createdByName ? ` · ${link.createdByName}` : ''}
          </span>
        </div>
        <div className="flex items-center gap-1 rounded-md border border-border-strong bg-surface p-1 pl-3">
          <span className="min-w-0 flex-1 select-all truncate font-mono text-[14px]">
            {linkDisplay(link.url)}
          </span>
          <Button size="sm" onClick={copy}>
            Copiar
          </Button>
        </div>
      </div>

      <a
        href={whatsappUrl(phone, text)}
        target="_blank"
        rel="noreferrer"
        className={`${buttonClass('primary')} w-full`}
      >
        Enviar no WhatsApp
      </a>

      <details className="group rounded-md border border-border">
        <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-[13px] font-medium">
          Ver a mensagem
          <span className="text-text-muted transition-transform group-open:rotate-180" aria-hidden>
            ▾
          </span>
        </summary>
        <p className="whitespace-pre-wrap border-t border-border px-3 py-3 text-[13px] text-text-muted">
          {text}
        </p>
      </details>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <a
          href={link.url}
          target="_blank"
          rel="noreferrer"
          className="text-[13px] font-medium text-accent-text hover:underline"
        >
          Ver como o cliente vê
        </a>
        <div className="flex gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              const sure = await ask({
                title: 'Gerar outro link?',
                text: 'Você escolhe o valor do novo. Quando ele for gerado, o atual para de funcionar.',
                confirm: 'Gerar outro',
              });
              if (sure) queryClient.setQueryData(linkKey(order.id), { link: null, provider });
            }}
          >
            Mudar o valor
          </Button>
          <Button
            size="sm"
            variant="danger"
            disabled={revoke.isPending}
            onClick={async () => {
              const sure = await ask({
                title: 'Desativar o link?',
                text: 'Quem abrir o endereço verá que o link não vale mais.',
                confirm: 'Desativar',
              });
              if (sure) revoke.mutate();
            }}
          >
            Desativar
          </Button>
        </div>
      </div>
    </div>
  );
}
