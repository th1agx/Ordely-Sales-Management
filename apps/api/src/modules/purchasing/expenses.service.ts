import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CurrencyRateData,
  CurrencyRatesDto,
  ExpenseData,
  ExpenseListDto,
  ExpenseQuery,
  UsdRateDto,
} from '@ordely/contracts';
import { rateSourceSchema } from '@ordely/contracts';
import { SUPPORTED_CURRENCIES, isCurrencyCode, quoteKindsFor } from '@ordely/domain';
import { monthDates } from '../../infrastructure/business-time.js';
import { MarketQuotes } from '../../infrastructure/market-quotes.js';
import { TenantContext } from '../../infrastructure/tenant-context.js';
import { TENANT_PRISMA, type TenantPrisma } from '../../infrastructure/tenant-prisma.js';
import { ValidationFailed } from '../../infrastructure/zod.pipe.js';
import { AllocationLedger } from '../fulfillment/ledger.js';
import type { Transaction } from '../orders/transaction.js';
import { AuditLog } from '../platform/audit-log.service.js';
import { baseCurrencyOf, listRateOf, resolveRate, suggestedRates } from './currency.js';
import { conflict } from './errors.js';
import { toExpense, totalOf } from './expense-view.js';

const LISTED = 500;

/** Despesas de uma lista (rateadas entre os pedidos) ou gerais (PRODUCT §6.10). */
@Injectable()
export class ExpensesService {
  constructor(
    @Inject(TENANT_PRISMA) private readonly prisma: TenantPrisma,
    private readonly tenant: TenantContext,
    private readonly audit: AuditLog,
    private readonly ledger: AllocationLedger,
    private readonly quotes: MarketQuotes,
  ) {}

  /** As despesas gerais, de um mês ou de sempre. */
  async list({ month }: ExpenseQuery): Promise<ExpenseListDto> {
    await this.quotes.ensureFresh(this.prisma);
    const range = month ? monthDates(month) : undefined;
    const rows = await this.prisma.expense.findMany({
      where: { purchaseCycleId: null, ...(range ? { incurredOn: range } : {}) },
      orderBy: [{ incurredOn: 'desc' }, { createdAt: 'desc' }],
      take: LISTED,
    });
    const base = await baseCurrencyOf(this.prisma);
    const items = rows.map((row) => toExpense(row, base));
    return {
      items,
      totalMinor: String(totalOf(items)),
      suggestedRates: await suggestedRates(this.prisma),
    };
  }

  async create(input: ExpenseData, idempotencyKey: string): Promise<{ id: string }> {
    const { organizationId, userId } = this.tenant.require();
    return this.prisma.$transaction(async (tx) => {
      await this.ledger.lock(tx);
      const repeated = await tx.expense.findFirst({ where: { idempotencyKey } });
      if (repeated) {
        if (repeated.amountMinor !== BigInt(input.amount.amountMinor)) {
          throw conflict('IDEMPOTENCY_CONFLICT');
        }
        return { id: repeated.id };
      }
      if (input.cycleId) await this.assertOpen(tx, input.cycleId);
      const { currency, amountMinor } = input.amount;
      const listRate = currency === 'USD' ? await listRateOf(tx, input.cycleId) : null;
      const typed = resolveRate(
        currency,
        await baseCurrencyOf(tx),
        input.exchangeRate ?? listRate ?? undefined,
      );
      const exchangeRate = listRate ?? typed;
      const expense = await tx.expense.create({
        data: {
          organizationId,
          purchaseCycleId: input.cycleId,
          description: input.description,
          amountMinor: BigInt(amountMinor),
          currency,
          exchangeRate,
          informedRate: listRate ? typed : null,
          incurredOn: new Date(`${input.incurredOn}T00:00:00Z`),
          recordedById: userId,
          idempotencyKey,
        },
      });
      await this.log(tx, 'expense.recorded', expense.id, {
        description: input.description,
        amountMinor,
        currency,
        exchangeRate,
      });
      return { id: expense.id };
    });
  }

  async remove(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.ledger.lock(tx);
      const expense = await tx.expense.findUnique({ where: { id } });
      if (!expense) throw new NotFoundException();
      if (expense.purchaseCycleId) await this.assertOpen(tx, expense.purchaseCycleId);
      await tx.expense.delete({ where: { id } });
      await this.log(tx, 'expense.deleted', id, {
        description: expense.description,
        amountMinor: String(expense.amountMinor),
        currency: expense.currency,
      });
    });
  }

  async usdRate(): Promise<UsdRateDto> {
    await this.quotes.ensureFresh(this.prisma);
    return { rate: (await suggestedRates(this.prisma))['USD'] ?? null };
  }

  async rates(): Promise<CurrencyRatesDto> {
    await this.quotes.ensureFresh(this.prisma);
    const base = await baseCurrencyOf(this.prisma);
    const configured = await this.prisma.currencyRate.findMany();
    const quoted = await this.prisma.marketQuote.findMany({ where: { quoteCurrency: base } });
    const quotes: CurrencyRatesDto['quotes'] = {};
    for (const currency of SUPPORTED_CURRENCIES) {
      if (!isCurrencyCode(base)) break;
      for (const kind of quoteKindsFor(currency, base)) {
        const row = quoted.find((quote) => quote.currency === currency && quote.kind === kind);
        if (!row) continue;
        quotes[currency] = {
          ...quotes[currency],
          [kind]: {
            rate: row.rate.toFixed(),
            provider: row.provider,
            quotedAt: row.quotedAt.toISOString(),
          },
        };
      }
    }
    return {
      settings: Object.fromEntries(
        configured.map((rate) => [
          rate.currency,
          {
            source: rateSourceSchema.parse(rate.source),
            rate: rate.rateToBase?.toFixed() ?? null,
            markupPercent: rate.markupPercent.toFixed(),
          },
        ]),
      ),
      suggested: await suggestedRates(this.prisma),
      quotes,
    };
  }

  async setRate({
    currency,
    source,
    rate,
    markupPercent,
  }: CurrencyRateData): Promise<CurrencyRatesDto> {
    const { organizationId } = this.tenant.require();
    await this.prisma.$transaction(async (tx) => {
      await this.ledger.lock(tx);
      const base = await baseCurrencyOf(tx);
      if (currency === base) {
        throw new ValidationFailed([
          { path: 'currency', message: 'A moeda em que você vende não precisa de taxa.' },
        ]);
      }
      if (
        source !== 'manual' &&
        !(
          isCurrencyCode(base) &&
          isCurrencyCode(currency) &&
          quoteKindsFor(currency, base).includes(source)
        )
      ) {
        throw new ValidationFailed([
          { path: 'source', message: 'Não há essa cotação para esta moeda. Digite a taxa.' },
        ]);
      }
      await tx.currencyRate.deleteMany({ where: { currency } });
      if (source === 'manual' && rate) {
        await tx.currencyRate.create({ data: { organizationId, currency, rateToBase: rate } });
      } else if (source !== 'manual') {
        await tx.currencyRate.create({ data: { organizationId, currency, source, markupPercent } });
      }
    });
    return this.rates();
  }

  private async assertOpen(tx: Transaction, cycleId: string) {
    const cycle = await tx.purchaseCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException();
    if (cycle.status !== 'open') throw conflict('CYCLE_CLOSED');
  }

  private log(tx: Transaction, action: string, entityId: string, data: Record<string, string>) {
    const { organizationId, userId } = this.tenant.require();
    return this.audit.record(tx, {
      organizationId,
      actorUserId: userId,
      action,
      entityType: 'expense',
      entityId,
      data,
    });
  }
}
