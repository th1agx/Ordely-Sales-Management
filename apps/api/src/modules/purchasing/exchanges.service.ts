import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { ExchangeInput } from '@ordely/contracts';
import { TenantContext } from '../../infrastructure/tenant-context.js';
import { TENANT_PRISMA, type TenantPrisma } from '../../infrastructure/tenant-prisma.js';
import { ValidationFailed } from '../../infrastructure/zod.pipe.js';
import { AllocationLedger } from '../fulfillment/ledger.js';
import type { Transaction } from '../orders/transaction.js';
import { AuditLog } from '../platform/audit-log.service.js';
import { baseCurrencyOf, listRateOf } from './currency.js';
import { conflict } from './errors.js';

/** Trocas de câmbio de uma lista: não são despesa, definem a taxa dos dólares dela. */
@Injectable()
export class ExchangesService {
  constructor(
    @Inject(TENANT_PRISMA) private readonly prisma: TenantPrisma,
    private readonly tenant: TenantContext,
    private readonly audit: AuditLog,
    private readonly ledger: AllocationLedger,
  ) {}

  async create(cycleId: string, input: ExchangeInput, idempotencyKey: string) {
    const { organizationId, userId } = this.tenant.require();
    return this.prisma.$transaction(
      async (tx) => {
        await this.ledger.lock(tx);
        await this.assertOpen(tx, cycleId);
        const repeated = await tx.cycleExchange.findFirst({ where: { idempotencyKey } });
        if (repeated) {
          if (
            repeated.purchaseCycleId !== cycleId ||
            repeated.paidMinor !== BigInt(input.paidMinor) ||
            repeated.usdMinor !== BigInt(input.usdMinor)
          ) {
            throw conflict('IDEMPOTENCY_CONFLICT');
          }
          return { id: repeated.id };
        }
        if ((await baseCurrencyOf(tx)) === 'USD') {
          throw new ValidationFailed([
            { path: 'usdMinor', message: 'Sua loja já vende em dólar: não há troca a registrar.' },
          ]);
        }
        const exchange = await tx.cycleExchange.create({
          data: {
            organizationId,
            purchaseCycleId: cycleId,
            paidMinor: BigInt(input.paidMinor),
            usdMinor: BigInt(input.usdMinor),
            exchangedOn: new Date(`${input.exchangedOn}T00:00:00Z`),
            recordedById: userId,
            idempotencyKey,
          },
        });
        await this.reprice(tx, cycleId);
        await this.log(tx, 'exchange.recorded', exchange.id, input.paidMinor, input.usdMinor);
        return { id: exchange.id };
      },
      { timeout: 20_000 },
    );
  }

  async remove(id: string): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        await this.ledger.lock(tx);
        const exchange = await tx.cycleExchange.findUnique({ where: { id } });
        if (!exchange) throw new NotFoundException();
        await this.assertOpen(tx, exchange.purchaseCycleId);
        await tx.cycleExchange.delete({ where: { id } });
        await this.reprice(tx, exchange.purchaseCycleId);
        const { paidMinor, usdMinor } = exchange;
        await this.log(tx, 'exchange.deleted', id, String(paidMinor), String(usdMinor));
      },
      { timeout: 20_000 },
    );
  }

  /**
   * Leva a taxa média às compras e despesas em dólar da lista. Sem nenhuma troca, cada uma
   * volta à taxa registrada nela.
   */
  private async reprice(tx: Transaction, cycleId: string) {
    const average = await listRateOf(tx, cycleId);
    const where = { purchaseCycleId: cycleId, currency: 'USD' };
    const select = { id: true, exchangeRate: true, informedRate: true } as const;
    const next = (row: {
      exchangeRate: { toFixed(): string };
      informedRate: { toFixed(): string } | null;
    }) => {
      const informed = row.informedRate?.toFixed() ?? row.exchangeRate.toFixed();
      return average
        ? { exchangeRate: average, informedRate: informed }
        : { exchangeRate: informed, informedRate: null };
    };
    for (const row of await tx.purchaseLine.findMany({ where, select })) {
      await tx.purchaseLine.update({ where: { id: row.id }, data: next(row) });
    }
    for (const row of await tx.expense.findMany({ where, select })) {
      await tx.expense.update({ where: { id: row.id }, data: next(row) });
    }
  }

  private async assertOpen(tx: Transaction, cycleId: string) {
    const cycle = await tx.purchaseCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException();
    if (cycle.status !== 'open') throw conflict('CYCLE_CLOSED');
  }

  private log(
    tx: Transaction,
    action: string,
    entityId: string,
    paidMinor: string,
    usdMinor: string,
  ) {
    const { organizationId, userId } = this.tenant.require();
    return this.audit.record(tx, {
      organizationId,
      actorUserId: userId,
      action,
      entityType: 'cycle_exchange',
      entityId,
      data: { paidMinor, usdMinor },
    });
  }
}
