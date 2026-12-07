'use client';

import {
  type PublicPaymentPageDto,
  checkoutSchema,
  publicPaymentPageSchema,
} from '@ordely/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { BrandMark } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { Shimmer } from '@/components/ui/loading';
import { FormError } from '@/features/auth/auth-shell';
import {
  amountIn,
  paymentMethodLabels,
  usdIn,
  usdRateText,
  withUsd,
} from '@/features/orders/labels';
import { whatsappUrl } from '@/features/orders/share';
import { byProvider, ofProvider } from '@/features/settings/payments-api';
import { ApiError, api } from '@/lib/api';

type Refusal = NonNullable<PublicPaymentPageDto['refusal']>;
type View = PublicPaymentPageDto;

const REFUSALS: Record<Refusal, { title: string; text: string }> = {
  paid: { title: 'Pedido pago', text: 'Recebemos o pagamento. Obrigado!' },
  revoked: { title: 'Link desativado', text: 'Este link não vale mais. Peça um novo à loja.' },
  draft: { title: 'Pedido em preparo', text: 'A loja ainda não confirmou este pedido.' },
  cancelled: { title: 'Pedido cancelado', text: 'Este pedido foi cancelado pela loja.' },
  below_minimum: {
    title: 'Fale com a loja',
    text: 'O saldo é menor que o mínimo para pagar pelo link.',
  },
  outdated: {
    title: 'O valor mudou',
    text: 'O saldo do pedido é menor que o valor deste link. Peça um novo à loja.',
  },
};

/** A situação da entrega, nas palavras do cliente e não nas da operação da loja. */
const DELIVERY: Record<View['order']['fulfillmentStatus'], string> = {
  draft: 'Em preparo',
  awaiting_purchase: 'A loja está separando os seus itens',
  partially_fulfilled: 'Parte do pedido já foi entregue',
  ready_for_delivery: 'Pronto para entrega',
  delivered: 'Entregue',
  cancelled: 'Cancelado',
};

/** Depois de pagar, o aviso do provedor pode levar alguns segundos: a página confere sozinha. */
const WATCH_MS = 5_000;
const WATCH_LIMIT = 12;

const longDate = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'America/Sao_Paulo',
});
const shortDate = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});
/** A previsão é só uma data (AAAA-MM-DD): lida em UTC para não voltar um dia. */
const dayOnly = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/**
 * A página que o cliente da loja abre pelo link (PRODUCT §6.15): o pedido, o saldo e um botão
 * que leva à página do provedor. É da loja, não da Ordely (DESIGN, Página de pagamento). Sem
 * conta, sem custo e sem dados de outros pedidos.
 */
export function PaymentPage({ token }: { token: string }) {
  const [returned] = useState(
    () =>
      typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('retorno'),
  );
  const page = useQuery({
    queryKey: ['public-payment', token],
    queryFn: () => api.get(`/public/payment-links/${token}`, publicPaymentPageSchema),
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
    refetchInterval: (query) =>
      returned && query.state.data?.refusal !== 'paid' && query.state.dataUpdateCount < WATCH_LIMIT
        ? WATCH_MS
        : false,
  });

  return (
    <div className="relative flex min-h-dvh flex-col bg-surface-subtle">
      {/* Uma faixa de cor no alto, que some no fundo: a página tem cara de recibo, não de app. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-accent/15 to-transparent"
      />
      <main
        id="conteudo"
        className="relative mx-auto flex w-full max-w-[440px] flex-1 flex-col gap-4 px-4 pt-8 pb-6 md:max-w-[960px] md:px-6 md:pt-12"
      >
        {page.data ? (
          <Order token={token} view={page.data} returned={returned} />
        ) : page.error ? (
          <Card>
            <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
              <p className="text-[17px] font-semibold">Link não encontrado</p>
              <p className="max-w-[30ch] text-text-muted">
                {page.error instanceof ApiError && page.error.status === 404
                  ? 'Confira o endereço com a loja que o enviou.'
                  : page.error.message}
              </p>
            </div>
          </Card>
        ) : (
          <Loading />
        )}
      </main>
      <footer className="flex items-center justify-center gap-1.5 px-4 pb-6 text-[12px] text-text-muted">
        <BrandMark size={14} />
        Pedido organizado com a Ordely
      </footer>
    </div>
  );
}

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={`rounded-xl border border-border bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.04),0_8px_24px_-12px_rgb(0_0_0/0.12)] ${className}`}
    >
      {children}
    </section>
  );
}

/** Um bloco de informação: título discreto e o conteúdo logo abaixo. */
function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <div className="flex items-baseline justify-between gap-3 border-b border-border px-5 py-3.5">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {aside ? <span className="text-[13px] text-text-muted">{aside}</span> : null}
      </div>
      <div className="px-5 py-4">{children}</div>
    </Card>
  );
}

function Loading() {
  return (
    <div role="status" aria-label="Carregando o pedido" className="skeleton flex flex-col gap-4">
      <div className="flex items-center gap-4 pt-2">
        <Shimmer className="size-16 shrink-0 rounded-2xl" />
        <div className="flex flex-1 flex-col gap-2">
          <Shimmer className="h-4" width="10rem" />
          <Shimmer className="h-3" width="13rem" />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="flex flex-col gap-3 p-6 md:order-2">
          <Shimmer className="h-3" width="6rem" />
          <Shimmer className="h-9" width="11rem" />
          <Shimmer className="mt-2 h-12 w-full rounded-md" />
        </Card>
        <Card className="flex flex-col gap-4 p-5 md:order-1">
          {[70, 55, 62].map((width) => (
            <div key={width} className="flex items-center gap-3">
              <Shimmer className="size-12 shrink-0 rounded-lg" />
              <Shimmer className="h-3" width={`${width}%`} />
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}

/** O logo da loja ou, sem ele, a inicial do nome num quadrado da cor de destaque. */
function StoreBadge({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  return logoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={logoUrl}
      alt=""
      width={64}
      height={64}
      className="size-16 shrink-0 rounded-2xl border border-border bg-surface object-contain p-1 shadow-sm"
    />
  ) : (
    <span
      aria-hidden
      className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-accent text-[26px] font-semibold text-on-accent shadow-sm"
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/** A foto do produto ou, sem ela, a inicial num quadrado neutro. */
function ItemPhoto({ name, url }: { name: string; url: string | null }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      width={48}
      height={48}
      loading="lazy"
      className="size-12 shrink-0 rounded-lg border border-border bg-surface object-cover"
    />
  ) : (
    <span
      aria-hidden
      className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-surface-subtle text-[15px] font-semibold text-text-muted"
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

function Order({ token, view, returned }: { token: string; view: View; returned: boolean }) {
  const { store, order } = view;
  const amount = amountIn(order.currency);
  const usd = usdIn(order.currency, view.usdRate);
  const money = (minor: string) => withUsd(amount(minor), usd(minor));
  const rate = usdRateText(order.currency, view.usdRate);
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <>
      <header className="flex items-center gap-4 pb-1">
        <StoreBadge name={store.name} logoUrl={store.logoUrl} />
        <div className="min-w-0">
          <h1 className="text-[20px] font-semibold leading-tight tracking-tight md:text-[24px]">
            {store.name}
          </h1>
          <p className="mt-1 text-[14px] text-text-muted">
            Pedido #{order.number} de {order.customerFirstName}
            {order.confirmedAt ? ` · feito em ${longDate.format(new Date(order.confirmedAt))}` : ''}
          </p>
        </div>
      </header>

      {returned && view.refusal !== 'paid' ? (
        <p
          role="status"
          className="flex items-center gap-3 rounded-lg border border-accent/25 bg-accent-subtle px-4 py-3 text-[14px]"
        >
          <span className="loader-track shrink-0" style={{ width: 32 }} aria-hidden>
            <span />
          </span>
          Se você concluiu o pagamento, a confirmação aparece aqui em instantes.
        </p>
      ) : null}

      {/* No celular o pagamento vem primeiro; no computador ele fica fixo à direita. */}
      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-4 md:sticky md:top-6 md:order-2">
          {view.refusal ? <RefusalCard view={view} /> : <PayCard token={token} view={view} />}
          {view.refusal ? null : <HowItWorks provider={view.provider} />}
        </div>

        <div className="flex min-w-0 flex-col gap-4 md:order-1">
          <Section
            title="Itens do pedido"
            aside={`${itemCount} ${itemCount === 1 ? 'item' : 'itens'}`}
          >
            <ul className="flex flex-col divide-y divide-border">
              {order.items.map((item, index) => (
                // Os itens não têm id na página pública; a ordem é a do pedido.
                <li key={index} className="flex items-center gap-3 py-3 first:pt-0">
                  <ItemPhoto name={item.name} url={item.photoUrl} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{item.name}</p>
                    <p className="text-[13px] text-text-muted tabular-nums">
                      {item.quantity} × {amount(item.unitPriceMinor)}
                    </p>
                  </div>
                  <span className="text-right font-medium tabular-nums">
                    {amount(item.totalMinor)}
                    <span className="block text-[13px] font-normal text-text-muted">
                      {usd(item.totalMinor)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-1 flex flex-col gap-1.5 border-t border-dashed border-border pt-3 text-[14px]">
              {order.discountMinor !== '0' || order.feeMinor !== '0' ? (
                <Row label="Subtotal" value={money(order.subtotalMinor)} />
              ) : null}
              {order.discountMinor !== '0' ? (
                <Row label="Desconto" value={`− ${money(order.discountMinor)}`} />
              ) : null}
              {order.feeMinor !== '0' ? <Row label="Taxa" value={money(order.feeMinor)} /> : null}
              <Row label="Total do pedido" value={money(order.totalMinor)} strong />
              {order.paidMinor !== '0' ? (
                <Row label="Já pago" value={`− ${money(order.paidMinor)}`} />
              ) : null}
              {rate ? <Row label="Cotação do dólar" value={rate} /> : null}
            </dl>
          </Section>

          <div className="grid gap-4 sm:grid-cols-2">
            <Section title="Entrega">
              <p className="font-medium">{DELIVERY[order.fulfillmentStatus]}</p>
              <p className="mt-1 text-[14px] text-text-muted">
                {order.fulfillmentStatus === 'delivered'
                  ? 'Todos os itens já foram entregues.'
                  : order.expectedDate
                    ? `Previsão: ${dayOnly.format(new Date(`${order.expectedDate}T00:00:00Z`))}.`
                    : 'A loja avisa quando estiver tudo pronto.'}
              </p>
            </Section>

            <Section title="Pagamentos">
              {order.payments.length === 0 ? (
                <p className="text-[14px] text-text-muted">Nenhum pagamento registrado ainda.</p>
              ) : (
                <ul className="flex flex-col gap-2 text-[14px]">
                  {order.payments.map((payment, index) => {
                    const refund = payment.amountMinor.startsWith('-');
                    return (
                      <li key={index} className="flex justify-between gap-3">
                        <span className="min-w-0 text-text-muted">
                          {shortDate.format(new Date(payment.paidAt))} ·{' '}
                          {refund ? 'Devolução' : paymentMethodLabels[payment.method]}
                          {payment.transactionId ? (
                            <span className="block select-all break-all font-mono text-[12px]">
                              {payment.transactionId}
                            </span>
                          ) : null}
                        </span>
                        <span className="tabular-nums">
                          {refund
                            ? `− ${money(payment.amountMinor.slice(1))}`
                            : money(payment.amountMinor)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>
          </div>

          <StoreContact store={store} orderNumber={order.number} />
        </div>
      </div>
    </>
  );
}

function PayCard({ token, view }: { token: string; view: View }) {
  const { order } = view;
  const amount = amountIn(order.currency);
  const usd = usdIn(order.currency, view.usdRate);
  const pay = useMutation({
    mutationFn: async () =>
      checkoutSchema.parse(await api.post(`/public/payment-links/${token}/checkout`)),
    // A página do provedor abre no lugar desta; ao terminar, ele volta para cá.
    onSuccess: ({ url }) => window.location.assign(url),
  });
  const partial = view.amountMinor !== order.balanceMinor;

  return (
    <Card className="flex flex-col gap-1 px-6 pt-6 pb-5">
      <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-text-muted">
        {partial ? 'Sinal do pedido' : 'Valor a pagar'}
      </p>
      <p className="text-[40px] font-semibold leading-tight tracking-tight tabular-nums">
        {amount(view.amountMinor)}
      </p>
      {view.usdRate ? (
        <p className="mb-2 text-[16px] text-text-muted tabular-nums">
          {usd(view.amountMinor)} · {usdRateText(order.currency, view.usdRate)}
        </p>
      ) : null}
      <p className="text-[14px] text-text-muted">
        {partial
          ? `Depois do sinal, ficam ${amount(String(BigInt(order.balanceMinor) - BigInt(view.amountMinor)))} para acertar com a loja.`
          : order.paidMinor !== '0'
            ? `É o que falta dos ${amount(order.totalMinor)} do pedido.`
            : 'É o valor total do pedido.'}
      </p>
      <p className="mt-3 text-[14px]">
        {view.provider === 'ton' ? (
          <span className="text-text-muted">Você paga na página do Ton.</span>
        ) : (
          <>
            <span className="font-medium">Pix</span> ou{' '}
            <span className="font-medium">cartão de crédito</span>
            <span className="text-text-muted">, na página {ofProvider(view.provider)}.</span>
          </>
        )}
      </p>
      <Button
        variant="primary"
        className="mt-4 h-[52px] w-full rounded-lg text-[16px]"
        disabled={pay.isPending}
        onClick={() => pay.mutate()}
      >
        {pay.isPending ? 'Abrindo o pagamento…' : `Pagar ${amount(view.amountMinor)}`}
      </Button>
      {view.usdRate ? (
        <p className="mt-2 text-center text-[12px] text-text-muted">
          Você paga em reais. O valor em dólar é uma referência, pela cotação de agora.
        </p>
      ) : null}
      <p className="mt-2 text-center text-[12px] text-text-muted">
        Pagamento seguro {byProvider(view.provider)}. A loja e a Ordely não veem os dados do seu
        cartão.
      </p>
      <FormError message={pay.error?.message} />
    </Card>
  );
}

function HowItWorks({ provider }: { provider: View['provider'] }) {
  const steps =
    provider === 'ton'
      ? [
          'Toque em pagar: a página do Ton abre no lugar desta.',
          'Conclua o pagamento por lá.',
          'A loja confere o recebimento e atualiza o pedido. Guarde o comprovante.',
        ]
      : [
          `Toque em pagar: a página ${ofProvider(provider)} abre no lugar desta.`,
          'Escolha Pix ou cartão e conclua por lá.',
          'Você volta para cá e o pedido aparece como pago, sem precisar mandar comprovante.',
        ];
  return (
    <Card className="px-5 py-4">
      <h2 className="text-[14px] font-semibold">Como funciona</h2>
      <ol className="mt-3 flex flex-col gap-2.5 text-[14px] text-text-muted">
        {steps.map((step, index) => (
          <li key={index} className="flex gap-3">
            <span className="w-4 shrink-0 font-semibold text-text tabular-nums">{index + 1}.</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function RefusalCard({ view }: { view: View }) {
  const refusal = view.refusal!;
  return (
    <Card className="flex flex-col items-center gap-2 px-6 py-8 text-center">
      {refusal === 'paid' ? (
        <span className="paid-check mb-1 flex size-14 items-center justify-center rounded-full bg-success/15 text-success">
          <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden>
            <path
              d="M5 12.5l4.5 4.5L19 7.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      ) : null}
      <p className="text-[18px] font-semibold">{REFUSALS[refusal].title}</p>
      <p className="max-w-[30ch] text-text-muted">{REFUSALS[refusal].text}</p>
    </Card>
  );
}

function StoreContact({ store, orderNumber }: { store: View['store']; orderNumber: number }) {
  const phone = store.phone;
  const whatsapp = phone?.startsWith('+')
    ? whatsappUrl(phone, `Olá! É sobre o pedido #${orderNumber}.`)
    : null;
  if (!phone && !store.email && !store.address) {
    return (
      <p className="px-1 text-[13px] text-text-muted">
        Dúvidas sobre o pedido? Responda à mensagem em que a loja mandou este link.
      </p>
    );
  }
  return (
    <Section title={`Fale com ${store.name}`}>
      <dl className="flex flex-col gap-2.5 text-[14px]">
        {phone ? (
          <ContactRow label="Telefone">
            {whatsapp ? (
              <a
                href={whatsapp}
                target="_blank"
                rel="noreferrer"
                className="text-accent-text hover:underline"
              >
                {phone} · WhatsApp
              </a>
            ) : (
              phone
            )}
          </ContactRow>
        ) : null}
        {store.email ? (
          <ContactRow label="E-mail">
            <a href={`mailto:${store.email}`} className="text-accent-text hover:underline">
              {store.email}
            </a>
          </ContactRow>
        ) : null}
        {store.address ? <ContactRow label="Endereço">{store.address}</ContactRow> : null}
      </dl>
    </Section>
  );
}

function ContactRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
      <dt className="w-20 shrink-0 text-text-muted">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? 'font-semibold' : 'text-text-muted'}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
