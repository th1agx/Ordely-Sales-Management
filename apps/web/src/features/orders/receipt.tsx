import type { OrderDto, OrganizationDto } from '@ordely/contracts';
import { Paper, paperDate } from '@/components/paper';
import { formatPhone, formatShortDate } from '@/lib/format';
import { balanceOf, paymentMethodLabels } from './labels';
import { DollarRate, Usd } from './usd';

/**
 * O comprovante que vai para o papel ou para um PDF: a loja, o cliente, os itens, o que foi pago
 * e o saldo. Não é documento fiscal, e diz isso. Só aparece na impressão.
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
  const phone = order.customer.whatsapp ?? order.customer.phone;

  return (
    <Paper
      aria-label="Comprovante"
      className="receipt"
      store={store}
      title={`Recibo do pedido #${order.number}`}
      lines={[
        `Pedido em ${paperDate(new Date(order.createdAt))}`,
        `Emitido em ${paperDate(new Date())}`,
      ]}
    >
      <div className="py-5">
        <h2>Cliente</h2>
        <p className="text-[12pt] font-semibold">{order.customer.name}</p>
        {phone ? <p className="paper-muted">{formatPhone(phone)}</p> : null}
      </div>

      <table>
        <thead>
          <tr>
            <th scope="col" className="w-14">
              Qtd.
            </th>
            <th scope="col">Produto</th>
            <th scope="col" className="w-32 text-right">
              Preço un.
            </th>
            <th scope="col" className="w-32 text-right">
              Valor
            </th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item) => (
            <tr key={item.id}>
              <td>{item.quantity}</td>
              <td className="font-semibold">{item.productName}</td>
              <td className="text-right">{amount(item.unitPriceMinor)}</td>
              <td className="text-right">
                {amount(item.subtotalMinor)}
                <Usd
                  minor={item.subtotalMinor}
                  currency={order.currency}
                  className="block paper-muted"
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
              <h2>Pagamentos</h2>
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
            className="block px-2.5 text-right paper-muted"
          />
          <Line label="Pago" value={amount(order.paidMinor)} />
          {order.lifecycle === 'cancelled' ? (
            <p className="paper-total">Pedido cancelado</p>
          ) : (
            <div className="paper-total flex justify-between">
              <dt>{balance > 0n ? 'A pagar' : 'Quitado'}</dt>
              <dd className="text-right tabular-nums">
                {amount(balance)}
                <Usd minor={balance} currency={order.currency} className="block paper-muted" />
              </dd>
            </div>
          )}
        </dl>
      </div>

      <footer className="paper-foot">
        {store.messageFooter ? <p className="mb-1">{store.messageFooter}</p> : null}
        <DollarRate currency={order.currency} className="mb-1" />
        <p>Comprovante sem valor fiscal.</p>
      </footer>
    </Paper>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between px-2.5 py-0.5 ${strong ? 'font-semibold' : ''}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
