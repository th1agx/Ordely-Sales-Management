import type { OrderEventDto, PaymentMethodDto } from '@ordely/contracts';
import { amountIn, paymentMethodLabels } from './labels';
import { sourceLabel } from './order-external';

interface Change {
  from: string | number;
  to: string | number;
}

interface Data {
  draft?: boolean;
  source?: string;
  reference?: string;
  totalMinor?: string | Change;
  amountMinor?: string;
  method?: PaymentMethodDto;
  paid?: 'refund' | 'keep' | null;
  refundedMinor?: string;
  reason?: string | null;
  text?: string;
  fields?: string[];
  items?: { name: string; quantity: number }[];
  added?: { name: string; quantity: number }[];
  removed?: { name: string; quantity: number }[];
  changed?: { name: string; quantity: Change; unitPriceMinor: Change }[];
}

const FIELD_LABELS: Record<string, string> = {
  customer: 'cliente trocado',
  expectedDate: 'previsão alterada',
  notes: 'observações alteradas',
  discount: 'desconto alterado',
  fee: 'taxa alterada',
};

function updates(data: Data, amount: (minor: string | number) => string): string[] {
  const total = typeof data.totalMinor === 'object' ? data.totalMinor : null;
  return [
    ...(data.added ?? []).map((item) => `adicionado ${item.quantity}x ${item.name}`),
    ...(data.removed ?? []).map((item) => `removido ${item.quantity}x ${item.name}`),
    ...(data.changed ?? []).flatMap(({ name, quantity, unitPriceMinor }) => [
      ...(quantity.from === quantity.to
        ? []
        : [`${name}: quantidade de ${quantity.from} para ${quantity.to}`]),
      ...(unitPriceMinor.from === unitPriceMinor.to
        ? []
        : [`${name}: preço de ${amount(unitPriceMinor.from)} para ${amount(unitPriceMinor.to)}`]),
    ]),
    ...(data.fields ?? []).map((field) => FIELD_LABELS[field] ?? field),
    ...(total && total.from !== total.to
      ? [`total de ${amount(total.from)} para ${amount(total.to)}`]
      : []),
  ];
}

const quantities = (data: Data) =>
  (data.items ?? []).map((item) => `${item.quantity}x ${item.name}`).join(', ');

/** Uma linha do histórico, a partir do registro de auditoria. */
export function describeEvent(event: OrderEventDto, currency: string): string {
  const data = (event.data ?? {}) as Data;
  const format = amountIn(currency);
  const amount = (minor: string | number | undefined) => format(String(minor ?? 0));

  switch (event.action) {
    case 'order.created':
      return `${
        data.source
          ? `Rascunho recebido de ${sourceLabel(data.source)}, nº ${data.reference}`
          : data.draft
            ? 'Rascunho criado'
            : 'Pedido criado'
      }, total ${amount(typeof data.totalMinor === 'string' ? data.totalMinor : 0)}`;
    case 'order.note_added':
      return `Anotação: ${data.text}`;
    case 'order.confirmed':
      return 'Pedido confirmado';
    case 'order.updated':
      return `Pedido alterado: ${updates(data, amount).join('; ')}`;
    case 'order.cancelled':
      if (data.paid === 'refund') {
        return `Pedido cancelado com estorno de ${amount(data.refundedMinor)}`;
      }
      return data.paid === 'keep'
        ? `Pedido cancelado, valor pago mantido: ${data.reason}`
        : 'Pedido cancelado';
    case 'order.returned':
      return `Devolução do cliente: ${quantities(data)}${
        data.refundedMinor && data.refundedMinor !== '0'
          ? `, com estorno de ${amount(data.refundedMinor)}`
          : ''
      }`;
    case 'payment.recorded':
      return `Pagamento de ${amount(data.amountMinor)} (${
        paymentMethodLabels[data.method ?? 'other']
      })`;
    case 'payment.refunded':
      return `Estorno de ${amount(data.amountMinor)}`;
    case 'payment_link.unapplied':
      return `Pagamento de ${amount(data.amountMinor)} pelo link não entrou no pedido: estava cancelado ou quitado`;
    case 'payment_link.unapplied_resolved':
      return `Pagamento de ${amount(data.amountMinor)} pelo link marcado como resolvido`;
    case 'payment.deleted':
      return `Pagamento de ${amount(data.amountMinor)} excluído`;
    case 'allocation.created':
      return `Compradas para o pedido: ${quantities(data)}`;
    case 'allocation.released':
      return `Liberadas para a sobra: ${quantities(data)}`;
    case 'allocation.moved':
      return `Unidades remanejadas entre pedidos: ${quantities(data)}`;
    case 'delivery.confirmed':
      return `Entregue: ${quantities(data)}`;
    case 'delivery.reverted':
      return `Entrega desfeita: ${quantities(data)}`;
    default:
      return event.action;
  }
}
