import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  AdminAuditDto,
  AdminContactInput,
  AdminEntryInput,
  AdminFinanceDto,
  AdminOverviewDto,
  AdminStoreDetailDto,
  AdminStoreDto,
  AdminTechnicalDto,
  AdminUserDto,
} from '@ordely/contracts';
import { entitlements } from '@ordely/domain';
import { businessDay, businessMonth, shiftMonth } from '../../infrastructure/business-time.js';
import { PrismaService } from '../../infrastructure/prisma.service.js';
import { discardExpired } from '../../infrastructure/request-metrics.js';
import { loadPlanCatalog } from '../identity/plan-catalog.js';
import { stateOf } from '../identity/subscription-access.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKS = 12;
/** Com menos lojas vendendo, a soma revelaria o valor de uma delas (ADMIN_CONSOLE §2). */
const STORES_TO_SHOW_SOLD = 3;
/** ponytail: sem paginação na API; quando passar disto, paginar e filtrar no banco. */
const LIST_LIMIT = 2000;
/** Limites das faixas de duração de `api_metrics`; quem passa de 3 s conta como 5 s. */
const LATENCY = [100, 300, 1000, 3000, 5000] as const;

const iso = (value: Date | null | undefined) => value?.toISOString() ?? null;
const dayOf = (value: Date) => value.toISOString().slice(0, 10);

/** Os `count` dias que terminam em `now`, no calendário de São Paulo. */
const lastDays = (now: Date, count: number) =>
  Array.from({ length: count }, (_, index) =>
    businessDay(new Date(now.getTime() - (count - 1 - index) * DAY_MS)),
  );

type Buckets = {
  count: number;
  under_100: number;
  under_300: number;
  under_1000: number;
  under_3000: number;
};

/** O limite da faixa em que a fração pedida das requisições já terminou. */
export function percentile(buckets: Buckets, fraction: number): number {
  const target = buckets.count * fraction;
  const upTo = [buckets.under_100, buckets.under_300, buckets.under_1000, buckets.under_3000];
  const index = upTo.findIndex((done) => done >= target);
  return LATENCY[index === -1 ? LATENCY.length - 1 : index]!;
}

/** O console da plataforma: usa o client sem escopo e responde só o que está listado aqui. */
@Injectable()
export class ConsoleService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(days: number, now = new Date()): Promise<AdminOverviewDto> {
    await discardExpired(this.prisma, now);
    const calendar = lastDays(now, days * 2);
    const start = calendar[0]!;
    const middle = calendar[days]!;
    const [daily, sets, sold, totals, activation, first] = await Promise.all([
      this.prisma.$queryRaw<
        {
          day: string;
          signups: number;
          people: number;
          orders: number;
          requests: number;
          errors: number;
        }[]
      >`
        WITH calendar AS (
          SELECT generate_series(${start}::date, ${calendar.at(-1)}::date, interval '1 day')::date AS day
        ),
        signups AS (
          SELECT (created_at AT TIME ZONE 'America/Sao_Paulo')::date AS day, count(*) AS n
          FROM users GROUP BY 1
        ),
        people AS (SELECT day, count(*) AS n FROM user_activity_days GROUP BY 1),
        sales AS (
          SELECT (created_at AT TIME ZONE 'America/Sao_Paulo')::date AS day, count(*) AS n
          FROM orders GROUP BY 1
        ),
        traffic AS (
          SELECT (hour AT TIME ZONE 'America/Sao_Paulo')::date AS day, sum(count) AS n,
                 sum(count) FILTER (WHERE status_class = 5) AS errors
          FROM api_metrics GROUP BY 1
        )
        SELECT to_char(calendar.day, 'YYYY-MM-DD') AS day,
               coalesce(signups.n, 0)::int AS signups, coalesce(people.n, 0)::int AS people,
               coalesce(sales.n, 0)::int AS orders, coalesce(traffic.n, 0)::int AS requests,
               coalesce(traffic.errors, 0)::int AS errors
        FROM calendar
        LEFT JOIN signups USING (day) LEFT JOIN people USING (day)
        LEFT JOIN sales USING (day) LEFT JOIN traffic USING (day)
        ORDER BY calendar.day`,
      this.prisma.$queryRaw<{ recent: boolean; people: number; stores: number }[]>`
        SELECT day >= ${middle}::date AS recent,
               count(DISTINCT a.user_id)::int AS people,
               count(DISTINCT m.organization_id)::int AS stores
        FROM user_activity_days a
        LEFT JOIN memberships m ON m.user_id = a.user_id AND m.deactivated_at IS NULL
        WHERE day >= ${start}::date
        GROUP BY 1`,
      this.prisma.$queryRaw<{ recent: boolean; stores: number; total: string }[]>`
        SELECT (confirmed_at AT TIME ZONE 'America/Sao_Paulo')::date >= ${middle}::date AS recent,
               count(DISTINCT organization_id)::int AS stores, sum(total_minor)::text AS total
        FROM orders
        WHERE currency = 'BRL' AND cancelled_at IS NULL
          AND (confirmed_at AT TIME ZONE 'America/Sao_Paulo')::date >= ${start}::date
        GROUP BY 1`,
      Promise.all([this.prisma.organization.count(), this.prisma.user.count()]),
      this.prisma.$queryRaw<
        { stores: number; product: number; sales: number; list: number; team: number }[]
      >`
        SELECT count(*)::int AS stores,
          count(*) FILTER (WHERE EXISTS (SELECT 1 FROM products p WHERE p.organization_id = o.id))::int AS product,
          count(*) FILTER (WHERE EXISTS (SELECT 1 FROM orders s WHERE s.organization_id = o.id))::int AS sales,
          count(*) FILTER (WHERE EXISTS (SELECT 1 FROM purchase_cycles c WHERE c.organization_id = o.id))::int AS list,
          count(*) FILTER (WHERE (SELECT count(*) FROM memberships m
                                  WHERE m.organization_id = o.id AND m.deactivated_at IS NULL) > 1)::int AS team
        FROM organizations o`,
      this.prisma.userActivityDay.findFirst({ orderBy: { day: 'asc' } }),
    ]);

    const before = daily.slice(0, days);
    const recent = daily.slice(days);
    const sum = (rows: typeof daily, key: 'signups' | 'orders' | 'requests' | 'errors') =>
      rows.reduce((total, row) => total + row[key], 0);
    const compare = (key: 'signups' | 'orders') => ({
      current: sum(recent, key),
      previous: sum(before, key),
    });
    const rate = (rows: typeof daily) =>
      sum(rows, 'requests') === 0 ? null : sum(rows, 'errors') / sum(rows, 'requests');
    const set = (current: boolean) => sets.find((row) => row.recent === current);
    const soldIn = (current: boolean) => {
      const row = sold.find((item) => item.recent === current);
      return row && row.stores >= STORES_TO_SHOW_SOLD ? row.total : null;
    };
    const [stores, users] = totals;
    const funnel = activation[0]!;

    return {
      trackingSince: first ? dayOf(first.day) : null,
      totals: { stores, users },
      activeStores: { current: set(true)?.stores ?? 0, previous: set(false)?.stores ?? 0 },
      activePeople: { current: set(true)?.people ?? 0, previous: set(false)?.people ?? 0 },
      newUsers: compare('signups'),
      orders: compare('orders'),
      errorRate: { current: rate(recent), previous: rate(before) },
      soldMinor: { current: soldIn(true), previous: soldIn(false) },
      series: daily.map((row) => ({
        day: row.day,
        signups: row.signups,
        activePeople: row.people,
        orders: row.orders,
        requests: row.requests,
        errors: row.errors,
      })),
      activation: {
        stores: funnel.stores,
        withProduct: funnel.product,
        withOrder: funnel.sales,
        withPurchaseList: funnel.list,
        withTeam: funnel.team,
      },
    };
  }

  async stores(now = new Date()): Promise<AdminStoreDto[]> {
    const since = (days: number) => new Date(now.getTime() - days * DAY_MS);
    const [organizations, usage, weeks] = await Promise.all([
      this.prisma.organization.findMany({
        orderBy: { createdAt: 'desc' },
        take: LIST_LIMIT,
        select: {
          id: true,
          name: true,
          contactPhone: true,
          createdAt: true,
          subscription: true,
          memberships: {
            where: { deactivatedAt: null },
            select: {
              role: true,
              user: { select: { name: true, email: true, lastSeenAt: true } },
            },
          },
          _count: { select: { products: true, orders: true, cycles: true } },
        },
      }),
      this.prisma.$queryRaw<{ id: string; recent: number; previous: number; last: Date }[]>`
        SELECT organization_id AS id,
               count(*) FILTER (WHERE created_at >= ${since(30)})::int AS recent,
               count(*) FILTER (WHERE created_at >= ${since(60)} AND created_at < ${since(30)})::int AS previous,
               max(created_at) AS last
        FROM orders GROUP BY 1`,
      this.prisma.$queryRaw<{ id: string; ago: number; n: number }[]>`
        SELECT organization_id AS id,
               floor(extract(epoch FROM ${now}::timestamptz - created_at) / 604800)::int AS ago,
               count(*)::int AS n
        FROM orders
        WHERE created_at >= ${since(WEEKS * 7)} AND created_at <= ${now}
        GROUP BY 1, 2`,
    ]);

    const catalog = await loadPlanCatalog(this.prisma);

    return organizations.map((organization) => {
      const state = stateOf(organization.subscription);
      const owner = organization.memberships.find((member) => member.role === 'owner');
      const orders = usage.find((row) => row.id === organization.id);
      const weekly = Array<number>(WEEKS).fill(0);
      for (const row of weeks) {
        if (row.id === organization.id && row.ago < WEEKS) weekly[WEEKS - 1 - row.ago] = row.n;
      }
      const seen = organization.memberships
        .map((member) => member.user.lastSeenAt?.getTime() ?? 0)
        .reduce((latest, time) => Math.max(latest, time), 0);
      return {
        organizationId: organization.id,
        name: organization.name,
        ownerName: owner?.user.name ?? null,
        ownerEmail: owner?.user.email ?? null,
        phone: organization.contactPhone,
        plan: state.plan,
        status: state.status,
        mode: entitlements(state, now, catalog).mode,
        trialEndsAt: iso(state.trialEndsAt),
        periodEndsAt: iso(state.periodEndsAt),
        pastDueSince: iso(state.pastDueSince),
        createdAt: organization.createdAt.toISOString(),
        people: organization.memberships.length,
        products: organization._count.products,
        purchaseLists: organization._count.cycles,
        ordersTotal: organization._count.orders,
        orders30: orders?.recent ?? 0,
        ordersPrevious30: orders?.previous ?? 0,
        weekly,
        lastOrderAt: iso(orders?.last),
        lastSeenAt: seen ? new Date(seen).toISOString() : null,
      };
    });
  }

  async store(organizationId: string): Promise<AdminStoreDetailDto> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: {
        memberships: {
          where: { deactivatedAt: null },
          orderBy: { createdAt: 'asc' },
          select: {
            role: true,
            user: { select: { name: true, email: true, lastSeenAt: true } },
          },
        },
        subscriptionEvents: { orderBy: { occurredAt: 'desc' }, take: 20 },
      },
    });
    if (!organization) throw new NotFoundException();
    return {
      members: organization.memberships.map((member) => ({
        name: member.user.name,
        email: member.user.email,
        role: member.role,
        lastSeenAt: iso(member.user.lastSeenAt),
      })),
      history: organization.subscriptionEvents.map((event) => ({
        fromPlan: event.fromPlan,
        fromStatus: event.fromStatus,
        toPlan: event.toPlan,
        toStatus: event.toStatus,
        occurredAt: event.occurredAt.toISOString(),
      })),
    };
  }

  async users(): Promise<AdminUserDto[]> {
    const users = await this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      take: LIST_LIMIT,
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        twoFactorEnabled: true,
        createdAt: true,
        lastSeenAt: true,
        // Só o nome do provedor: senha e tokens da conta nunca são lidos.
        accounts: { select: { providerId: true } },
        memberships: {
          where: { deactivatedAt: null },
          select: { role: true, organization: { select: { name: true } } },
        },
      },
    });
    return users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      twoFactor: user.twoFactorEnabled,
      google: user.accounts.some((account) => account.providerId === 'google'),
      createdAt: user.createdAt.toISOString(),
      lastSeenAt: iso(user.lastSeenAt),
      stores: user.memberships.map((member) => ({
        name: member.organization.name,
        role: member.role,
      })),
    }));
  }

  async technical(days: number, now = new Date()): Promise<AdminTechnicalDto> {
    const calendar = lastDays(now, days * 2);
    const start = calendar[0]!;
    const middle = calendar[days]!;
    const [series, routes, size] = await Promise.all([
      this.prisma.$queryRaw<{ day: string; requests: number; errors: number }[]>`
        SELECT to_char((hour AT TIME ZONE 'America/Sao_Paulo')::date, 'YYYY-MM-DD') AS day,
               sum(count)::int AS requests,
               coalesce(sum(count) FILTER (WHERE status_class = 5), 0)::int AS errors
        FROM api_metrics
        WHERE (hour AT TIME ZONE 'America/Sao_Paulo')::date >= ${start}::date
        GROUP BY 1`,
      this.prisma.$queryRaw<
        (Buckets & {
          method: string;
          route: string;
          errors4xx: number;
          errors5xx: number;
          average: number;
        })[]
      >`
        SELECT method, route, sum(count)::int AS count,
               coalesce(sum(count) FILTER (WHERE status_class = 4), 0)::int AS "errors4xx",
               coalesce(sum(count) FILTER (WHERE status_class = 5), 0)::int AS "errors5xx",
               round(sum(total_ms) / sum(count))::int AS average,
               sum(under_100)::int AS under_100, sum(under_300)::int AS under_300,
               sum(under_1000)::int AS under_1000, sum(under_3000)::int AS under_3000
        FROM api_metrics
        WHERE (hour AT TIME ZONE 'America/Sao_Paulo')::date >= ${middle}::date
        GROUP BY method, route
        ORDER BY count DESC`,
      this.prisma.$queryRaw<{ bytes: number }[]>`
        SELECT pg_database_size(current_database())::float8 AS bytes`,
    ]);
    const total = routes.reduce<Buckets>(
      (sum, row) => ({
        count: sum.count + row.count,
        under_100: sum.under_100 + row.under_100,
        under_300: sum.under_300 + row.under_300,
        under_1000: sum.under_1000 + row.under_1000,
        under_3000: sum.under_3000 + row.under_3000,
      }),
      { count: 0, under_100: 0, under_300: 0, under_1000: 0, under_3000: 0 },
    );
    const byDay = calendar.map((day) => {
      const row = series.find((item) => item.day === day);
      return { day, requests: row?.requests ?? 0, errors: row?.errors ?? 0 };
    });
    const requests = (from: number, to: number) =>
      byDay.slice(from, to).reduce((sum, row) => sum + row.requests, 0);
    return {
      requests: { current: requests(days, days * 2), previous: requests(0, days) },
      p50Ms: total.count ? percentile(total, 0.5) : null,
      p95Ms: total.count ? percentile(total, 0.95) : null,
      series: byDay,
      routes: routes.map((row) => ({
        method: row.method,
        route: row.route,
        requests: row.count,
        errors4xx: row.errors4xx,
        errors5xx: row.errors5xx,
        averageMs: row.average,
        p95Ms: percentile(row, 0.95),
      })),
      databaseBytes: Math.round(size[0]!.bytes),
    };
  }

  async auditTrail(): Promise<AdminAuditDto> {
    const rows = await this.prisma.adminAccessLog.findMany({
      orderBy: { occurredAt: 'desc' },
      take: 300,
    });
    const ids = (values: (string | null)[]) => [...new Set(values.filter((id) => id !== null))];
    const [actors, stores] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: ids(rows.map((row) => row.actorUserId)) } },
        select: { id: true, email: true },
      }),
      this.prisma.organization.findMany({
        where: { id: { in: ids(rows.map((row) => row.targetOrganizationId)) } },
        select: { id: true, name: true },
      }),
    ]);
    return rows.map((row) => ({
      id: row.id,
      occurredAt: row.occurredAt.toISOString(),
      actorEmail: actors.find((actor) => actor.id === row.actorUserId)?.email ?? null,
      action: row.action,
      storeName: stores.find((store) => store.id === row.targetOrganizationId)?.name ?? null,
      detail: row.data === null ? null : JSON.stringify(row.data),
    }));
  }

  /** O e-mail ou WhatsApp sai do aparelho de quem administra; aqui fica só o registro. */
  async contact(organizationId: string, input: AdminContactInput, actorUserId: string) {
    const store = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true },
    });
    if (!store) throw new NotFoundException();
    await this.prisma.adminAccessLog.create({
      data: {
        actorUserId,
        action: 'store.contacted',
        targetOrganizationId: organizationId,
        data: { channel: input.channel, reason: input.reason },
      },
    });
  }

  async finance(now = new Date()): Promise<AdminFinanceDto> {
    const current = businessMonth(now);
    const months = Array.from({ length: 12 }, (_, index) => shiftMonth(current, index - 11));
    const entries = await this.prisma.platformEntry.findMany({
      where: { occurredOn: { gte: new Date(`${months[0]}-01T00:00:00Z`) } },
      orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }],
      take: LIST_LIMIT,
    });
    const total = (month: string, kind: string) =>
      entries
        .filter((entry) => entry.kind === kind && dayOf(entry.occurredOn).startsWith(month))
        .reduce((sum, entry) => sum + entry.amountMinor, 0n)
        .toString();
    return {
      months: months.map((month) => ({
        month,
        incomeMinor: total(month, 'income'),
        costMinor: total(month, 'cost'),
      })),
      entries: entries.map((entry) => ({
        id: entry.id,
        kind: entry.kind as 'income' | 'cost',
        description: entry.description,
        amountMinor: entry.amountMinor.toString(),
        occurredOn: dayOf(entry.occurredOn),
      })),
    };
  }

  async addEntry(input: AdminEntryInput, actorUserId: string) {
    await this.prisma.$transaction([
      this.prisma.platformEntry.create({
        data: {
          kind: input.kind,
          description: input.description,
          amountMinor: BigInt(input.amountMinor),
          occurredOn: new Date(`${input.occurredOn}T00:00:00Z`),
          createdByUserId: actorUserId,
        },
      }),
      this.prisma.adminAccessLog.create({
        data: { actorUserId, action: 'entry.added', data: { ...input } },
      }),
    ]);
  }

  async removeEntry(id: string, actorUserId: string) {
    await this.prisma.$transaction(async (tx) => {
      const entry = await tx.platformEntry.findUnique({ where: { id } });
      if (!entry) throw new NotFoundException();
      await tx.platformEntry.delete({ where: { id } });
      await tx.adminAccessLog.create({
        data: {
          actorUserId,
          action: 'entry.removed',
          data: {
            kind: entry.kind,
            description: entry.description,
            amountMinor: entry.amountMinor.toString(),
            occurredOn: dayOf(entry.occurredOn),
          },
        },
      });
    });
  }
}
