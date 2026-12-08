import { NotFoundException } from '@nestjs/common';
import { financialStatus, fulfillmentStatus, itemFees, itemSubtotal } from '@ordely/domain';
import type { TenantPrisma } from '../../infrastructure/tenant-prisma.js';
import { conflict } from './errors.js';

export type Transaction = Parameters<Parameters<TenantPrisma['$transaction']>[0]>[0];

/**
 * Trava o pedido até o fim da transação: duas operações sobre o mesmo pedido passam uma de
 * cada vez. É SQL cru, por isso a organização é filtrada aqui.
 */
export async function lockOrder(tx: Transaction, organizationId: string, orderId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM orders
    WHERE organization_id = ${organizationId}::uuid AND id = ${orderId}::uuid
    FOR UPDATE`;
  if (rows.length === 0) throw new NotFoundException();
  return tx.order.findUniqueOrThrow({
    where: { id: orderId },
    include: { items: { orderBy: { position: 'asc' } }, payments: true },
  });
}

export type LockedOrder = Awaited<ReturnType<typeof lockOrder>>;

/**
 * Único caminho que grava totais, valor pago e status: tudo é recalculado a partir dos itens
 * e dos pagamentos, na transação da operação que os mudou (DOMAIN_MODEL §5).
 */
export async function recalculateOrder(tx: Transaction, orderId: string): Promise<void> {
  // A leitura passa pelo filtro da organização; o SQL cru da trava repete o filtro, como em
  // `lockOrder`, para nunca travar o pedido de outra loja.
  const { organizationId } = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    select: { organizationId: true },
  });
  // Trava antes de ler: um pagamento simultâneo não pode ficar de fora da conta.
  await tx.$queryRaw`
    SELECT id FROM orders
    WHERE organization_id = ${organizationId}::uuid AND id = ${orderId}::uuid
    FOR UPDATE`;
  const order = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    include: { items: true, payments: true },
  });
  const subtotalMinor = order.items.reduce((sum, item) => sum + itemSubtotal(item), 0n);
  const byItem = itemFees(order.items);
  const feeMinor = byItem > 0n ? byItem : order.feeMinor;
  const totalMinor = subtotalMinor - order.discountMinor + feeMinor;
  const paidMinor = order.payments.reduce((sum, payment) => sum + payment.amountMinor, 0n);
  if (paidMinor > totalMinor) throw conflict('TOTAL_BELOW_PAID');

  await tx.order.update({
    where: { id: orderId },
    data: {
      subtotalMinor,
      feeMinor,
      totalMinor,
      paidMinor,
      fulfillmentStatus: fulfillmentStatus(order.lifecycle, order.items),
      financialStatus: financialStatus({
        lifecycle: order.lifecycle,
        totalMinor,
        paidMinor,
        hasRefunds: order.payments.some((payment) => payment.amountMinor < 0n),
      }),
    },
  });
}
