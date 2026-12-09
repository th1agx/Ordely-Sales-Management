import type { AttentionOrderDto, DashboardDto } from '@ordely/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Panel } from '@/components/page-header';
import { Button, buttonClass } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { ORDERS_KEY, ordersApi } from '@/features/orders/api';
import { useSession } from '@/features/session/session-gate';
import { formatShortDate } from '@/lib/format';
import { messages } from '@/messages/pt-BR';

type Group = DashboardDto['attention']['late'];

/** A quantidade do assunto, num quadrado à esquerda da linha. */
const COUNT =
  'flex size-10 shrink-0 items-center justify-center rounded-md bg-accent-subtle text-[16px] font-semibold text-accent-text';

/**
 * Primeiro o que pede ação (PRODUCT §8): uma linha por assunto, que se abre nos itens, cada um
 * com o caminho direto.
 */
export function Attention({
  data,
  amount,
}: {
  data: DashboardDto;
  amount: (minor: string) => string;
}) {
  const purchasing = useSession().can('purchasing');
  const { late, ready, unpaid, drafts, unavailable } = data.attention;
  const toBuy = data.unitsToBuy > 0;
  const nothing =
    late.total + drafts.total + ready.total + unpaid.total + unavailable.length === 0 && !toBuy;
  const due = (order: AttentionOrderDto) => {
    const when = order.expectedDate
      ? `previsto para ${formatShortDate(new Date(`${order.expectedDate}T12:00:00Z`))}`
      : 'sem previsão';
    return order.balanceMinor === '0'
      ? `${when} · pago`
      : `${when} · deve ${amount(order.balanceMinor)}`;
  };

  return (
    <Panel plain title={messages.dashboard.attention}>
      {nothing ? <p className="py-3 text-text-muted">{messages.dashboard.attentionEmpty}</p> : null}
      <div className="flex flex-col gap-2">
        {toBuy ? (
          <Link
            href={
              !purchasing
                ? '/pedidos?filtro=aguardando'
                : data.ordersWithoutCycle > 0
                  ? '/compras/nova'
                  : '/compras'
            }
            className="flex min-h-16 items-center gap-3 rounded-md border border-border bg-surface px-3 py-2 hover:bg-surface-subtle"
          >
            <span aria-hidden className={COUNT}>
              {data.unitsToBuy}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">
                Comprar {data.unitsToBuy === 1 ? '1 unidade' : `${data.unitsToBuy} unidades`}
              </span>
              <span className="block truncate text-xs text-text-muted">
                {data.ordersWithoutCycle > 0
                  ? `${data.ordersWithoutCycle} ${data.ordersWithoutCycle === 1 ? 'pedido' : 'pedidos'} sem lista`
                  : 'faltam nas listas de compra'}
              </span>
            </span>
            <span aria-hidden className={buttonClass('secondary', 'sm', 'max-sm:hidden')}>
              Abrir
            </span>
          </Link>
        ) : null}
        <Orders
          one="Pedido atrasado"
          many="Pedidos atrasados"
          group={late}
          action="Abrir"
          detail={due}
          urgent
        />
        <Orders
          one="Rascunho para confirmar"
          many="Rascunhos para confirmar"
          group={drafts}
          action="Confirmar"
          detail={(order) => `${amount(order.balanceMinor)} · rascunho`}
          more="/pedidos?filtro=rascunhos"
          confirmable
        />
        <Orders
          one="Pronto para entrega"
          many="Prontos para entrega"
          group={ready}
          action="Entregar"
          detail={due}
          more="/pedidos?filtro=prontos"
        />
        <Orders
          one="Entregue com saldo"
          many="Entregues com saldo"
          group={unpaid}
          action="Receber"
          detail={(order) => `deve ${amount(order.balanceMinor)}`}
          more="/pedidos?filtro=saldo"
        />
        {unavailable.length > 0 ? (
          <Subject
            count={unavailable.length}
            title={unavailable.length === 1 ? 'Produto indisponível' : 'Produtos indisponíveis'}
            summary={unavailable.map((item) => item.productName).join(', ')}
          >
            {unavailable.map((item) => (
              <Item
                key={`${item.cycleId}-${item.productId}`}
                href={purchasing ? `/compras/${item.cycleId}?filtro=indisponivel` : '/pedidos'}
                title={item.productName}
                detail={`${item.cycleName}${item.waiting > 0 ? ` · pedidos esperam ${item.waiting}` : ''}`}
                action={purchasing ? 'Ver lista' : 'Ver pedidos'}
              />
            ))}
          </Subject>
        ) : null}
      </div>
    </Panel>
  );
}

function Orders({
  one,
  many,
  group,
  action,
  detail,
  more,
  urgent = false,
  confirmable = false,
}: {
  one: string;
  many: string;
  group: Group;
  action: string;
  detail: (order: AttentionOrderDto) => string;
  more?: string;
  urgent?: boolean;
  /** Rascunhos: quem registra pedidos confirma ali mesmo, sem abrir a ficha. */
  confirmable?: boolean;
}) {
  const selling = useSession().can('sales.write');
  const [first] = group.orders;
  if (!first) return null;
  const hidden = group.total - group.orders.length;
  return (
    <Subject
      count={group.total}
      title={group.total === 1 ? one : many}
      summary={`${first.customerName} #${first.number}${
        group.total > 1 ? ` e mais ${group.total - 1}` : ''
      }`}
      urgent={urgent}
    >
      {group.orders.map((order) =>
        confirmable && selling ? (
          <ConfirmItem key={order.orderId} order={order} detail={detail(order)} action={action} />
        ) : (
          <Item
            key={order.orderId}
            href={`/pedidos/${order.number}`}
            title={`${order.customerName} #${order.number}`}
            detail={detail(order)}
            action={confirmable ? 'Abrir' : action}
          />
        ),
      )}
      {hidden > 0 ? (
        <li className="py-2 text-xs text-text-muted">
          {more ? (
            <Link href={more} className="text-accent-text">
              Mais {hidden} na lista de pedidos
            </Link>
          ) : (
            `Mais ${hidden}.`
          )}
        </li>
      ) : null}
    </Subject>
  );
}

function Subject({
  count,
  title,
  summary,
  urgent = false,
  children,
}: {
  count: number;
  title: string;
  summary: string;
  urgent?: boolean;
  children: ReactNode;
}) {
  return (
    <details className="group rounded-md border border-border bg-surface px-3">
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 py-2 [&::-webkit-details-marker]:hidden">
        <span className={`${COUNT} ${urgent ? 'text-danger!' : ''}`}>{count}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{title}</span>
          <span className="block truncate text-xs text-text-muted">{summary}</span>
        </span>
        <ChevronDown
          size={16}
          aria-hidden
          className="shrink-0 text-text-faint group-open:rotate-180"
        />
      </summary>
      <ul className="divide-y divide-border border-t border-border sm:pl-13">{children}</ul>
    </details>
  );
}

function Item({
  href,
  title,
  detail,
  action,
}: {
  href: string;
  title: string;
  detail: string;
  action: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-14 items-center justify-between gap-3 py-2 hover:bg-surface-subtle"
      >
        <span className="min-w-0">
          <span className="block truncate font-semibold">{title}</span>
          <span className="block truncate text-xs text-text-muted">{detail}</span>
        </span>
        <span className={buttonClass('secondary', 'sm', 'pointer-events-none')}>{action}</span>
      </Link>
    </li>
  );
}

/** Uma linha de rascunho com o botão que confirma o pedido ali mesmo. */
function ConfirmItem({
  order,
  detail,
  action,
}: {
  order: AttentionOrderDto;
  detail: string;
  action: string;
}) {
  const queryClient = useQueryClient();
  const notify = useToast();
  const confirm = useMutation({
    mutationFn: () => ordersApi.confirm(order.orderId),
    onSuccess: async () => {
      // O pedido confirmado vira demanda: lista de compras e painel mudam junto.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ORDERS_KEY }),
        queryClient.invalidateQueries({ queryKey: ['purchasing'] }),
      ]);
      notify(`Pedido #${order.number} confirmado.`);
    },
    onError: (error) => notify(error.message, 'error'),
  });
  return (
    <li className="flex min-h-14 items-center justify-between gap-3 py-2">
      <Link href={`/pedidos/${order.number}`} className="min-w-0 hover:text-accent-text">
        <span className="block truncate font-semibold">
          {order.customerName} #{order.number}
        </span>
        <span className="block truncate text-xs text-text-muted">{detail}</span>
      </Link>
      <Button size="sm" disabled={confirm.isPending} onClick={() => confirm.mutate()}>
        {confirm.isPending ? 'Confirmando…' : action}
      </Button>
    </li>
  );
}
