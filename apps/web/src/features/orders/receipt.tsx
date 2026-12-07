import type { OrderDto, OrganizationDto } from '@ordely/contracts';
import { StoreLogo } from '@/features/session/store-logo';
import { formatPhone, formatShortDate } from '@/lib/format';
import { balanceOf, paymentMethodLabels } from './labels';
import { DollarRate, Usd } from './usd';

const fullDate = (date: Date) =>
  date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

/**
 * O comprovante que vai para o papel ou para um PDF: a loja, o cliente, os itens, o que foi pago
 * e o saldo. Não é documento fiscal, e diz isso. Só aparece na impressão, em preto sobre branco.
 */
export function Receipt({
  order,
  store,
  amount,
}: {
  order: OrderDto;
  store: OrganizationDto;
  amount: (minor: string | bigint) => string;
}) {
  const balance = balanceOf(order);
  const contact = [
    store.contactPhone ? formatPhone(store.contactPhone) : null,
    store.contactEmail,
  ].filter(Boolean);
  const phone = order.customer.whatsapp ?? order.customer.phone;

  return (
    <section
      aria-label="Comprovante"
      className="receipt hidden text-[11pt] leading-snug text-black print:block"
    >
      <header className="flex items-start justify-between gap-8 border-b-2 border-black pb-5">
        <div className="flex min-w-0 items-start gap-3">
          <StoreLogo organization={store} className="h-14 w-14" />
          <div className="min-w-0">
            <p className="text-[16pt] font-semibold leading-tight tracking-[-0.02em]">
              {store.name}
            </p>
            {store.address ? <p className="mt-1 text-neutral-600">{store.address}</p> : null}
            {contact.length > 0 ? <p className="text-neutral-600">{contact.join(' · ')}</p> : null}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[9pt] font-semibold uppercase tracking-[0.08em] text-neutral-500">
            Recibo
          </p>
          <p className="text-[16pt] font-semibold leading-tight">Pedido #{order.number}</p>
          <p className="mt-1 text-neutral-600">Pedido em {fullDate(new Date(order.createdAt))}</p>
          <p className="text-neutral-600">Emitido em {fullDate(new Date())}</p>
        </div>
      </header>

      <div className="py-5">
        <p className="text-[9pt] font-semibold uppercase tracking-[0.08em] text-neutral-500">
          Cliente
        </p>
        <p className="mt-0.5 text-[12pt] font-semibold">{order.customer.name}</p>
        {phone ? <p className="text-neutral-600">{formatPhone(phone)}</p> : null}
      </div>

      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-black text-[9pt] uppercase tracking-[0.06em] text-neutral-500">
            <th scope="col" className="w-14 py-2 text-left font-semibold">
              Qtd.
            </th>
            <th scope="col" className="py-2 text-left font-semibold">
              Produto
            </th>
            <th scope="col" className="w-32 py-2 text-right font-semibold">
              Preço un.
            </th>
            <th scope="col" className="w-32 py-2 text-right font-semibold">
              Valor
            </th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item) => (
            <tr key={item.id} className="border-b border-neutral-300 break-inside-avoid">
              <td className="py-2.5 tabular-nums">{item.quantity}</td>
              <td className="py-2.5 pr-4">{item.productName}</td>
              <td className="py-2.5 text-right tabular-nums">{amount(item.unitPriceMinor)}</td>
              <td className="py-2.5 text-right tabular-nums">
                {amount(item.subtotalMinor)}
                <Usd
                  minor={item.subtotalMinor}
                  currency={order.currency}
                  className="block text-[9pt] text-neutral-500"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-5 flex justify-between gap-10 break-inside-avoid">
        <div className="min-w-0 flex-1">
          {order.payments.length > 0 ? (
            <>
              <p className="text-[9pt] font-semibold uppercase tracking-[0.08em] text-neutral-500">
                Pagamentos
              </p>
              <ul className="mt-1">
                {order.payments.map((payment) => (
                  <li key={payment.id} className="flex justify-between gap-4 py-0.5">
                    <span>
                      {formatShortDate(new Date(payment.paidAt))} ·{' '}
                      {paymentMethodLabels[payment.method]}
                      {payment.refundOfPaymentId ? ' · estorno' : ''}
                    </span>
                    <span className="tabular-nums">{amount(payment.amountMinor)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
        <dl className="w-64 shrink-0">
          {order.discountMinor !== '0' || order.feeMinor !== '0' ? (
            <Line label="Subtotal" value={amount(order.subtotalMinor)} />
          ) : null}
          {order.discountMinor !== '0' ? (
            <Line label="Desconto" value={`− ${amount(order.discountMinor)}`} />
          ) : null}
          {order.feeMinor !== '0' ? <Line label="Taxa" value={amount(order.feeMinor)} /> : null}
          <Line label="Total" value={amount(order.totalMinor)} strong />
          <Usd
            minor={order.totalMinor}
            currency={order.currency}
            className="block text-right text-[9pt] text-neutral-500"
          />
          <Line label="Pago" value={amount(order.paidMinor)} />
          {order.lifecycle === 'cancelled' ? (
            <p className="mt-2 border-t-2 border-black pt-2 font-semibold">Pedido cancelado</p>
          ) : (
            <div className="mt-2 flex justify-between border-t-2 border-black pt-2 text-[13pt] font-semibold">
              <dt>{balance > 0n ? 'A pagar' : 'Quitado'}</dt>
              <dd className="text-right tabular-nums">
                {amount(balance)}
                <Usd
                  minor={balance}
                  currency={order.currency}
                  className="block text-[9pt] font-normal text-neutral-500"
                />
              </dd>
            </div>
          )}
        </dl>
      </div>

      <footer className="mt-10 border-t border-neutral-300 pt-3 text-[9pt] text-neutral-500">
        {store.messageFooter ? (
          <p className="mb-1 text-neutral-700">{store.messageFooter}</p>
        ) : null}
        <DollarRate currency={order.currency} className="mb-1" />
        <p>Comprovante sem valor fiscal.</p>
      </footer>
    </section>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between py-0.5 ${strong ? 'font-semibold' : ''}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
