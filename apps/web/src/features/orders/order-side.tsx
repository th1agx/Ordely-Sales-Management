'use client';

import type { OrderDto } from '@ordely/contracts';
import { addressLines, hideDocument } from '@ordely/domain';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Panel } from '@/components/page-header';
import { Facts } from '@/components/ui/key-figures';
import { customersApi } from '@/features/customers/api';
import { formatPhone } from '@/lib/format';
import { ordersApi } from './api';
import { amountIn, balanceOf, withUsd } from './labels';
import { useUsd } from './usd';

/** Quem comprou, como falar com a pessoa e o que mais ela deve. */
export function OrderCustomer({ order }: { order: OrderDto }) {
  const id = order.customer.id;
  const customer = useQuery({
    queryKey: ['customers', 'one', id],
    queryFn: () => customersApi.get(id),
  });
  const overview = useQuery({
    queryKey: ['orders', 'overview', id],
    queryFn: () => ordersApi.overview(id),
  });
  const open = useQuery({
    queryKey: ['orders', 'open', id],
    queryFn: () => ordersApi.list({ customerId: id, filter: 'with_balance', limit: 100 }),
  });
  const amount = amountIn(order.currency);
  const usd = useUsd(order.currency);
  const money = (minor: string | bigint) => withUsd(amount(minor), usd(minor));
  const phone = customer.data?.whatsapp ?? customer.data?.phone;
  const lines = customer.data
    ? addressLines({ ...customer.data, number: customer.data.streetNumber })
    : [];
  const others = open.data?.items.filter((other) => other.id !== order.id) ?? [];

  return (
    <Panel title="Cliente">
      <Facts
        facts={[
          [
            'Nome',
            <Link key="name" href={`/clientes/${id}`} className="text-accent-text">
              Ver ficha
            </Link>,
          ],
          ['WhatsApp', phone ? formatPhone(phone) : '–'],
          ['Documento', customer.data?.document ? hideDocument(customer.data.document) : '–'],
          [
            'Endereço',
            lines.length > 0
              ? lines.map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))
              : '–',
          ],
          [
            'Deve ao todo',
            <span key="owes" className="font-mono">
              {overview.data?.receivableMinor ? money(overview.data.receivableMinor) : '–'}
            </span>,
          ],
          ...others.slice(0, 5).map((other): [string, React.ReactNode] => [
            `Em aberto #${other.number}`,
            <Link
              key={other.id}
              href={`/pedidos/${other.number}`}
              className="font-mono text-accent-text"
            >
              {money(balanceOf(other))}
            </Link>,
          ]),
        ]}
      />
    </Panel>
  );
}
