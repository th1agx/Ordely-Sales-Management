import type { PrismaClient } from '../generated/prisma/client.js';
import type { TenantContext } from './tenant-context.js';

/** Campo que identifica a organização em cada modelo isolado. Todo modelo comercial entra aqui. */
const TENANT_FIELDS: Readonly<Record<string, string>> = {
  Organization: 'id',
  OrganizationLogo: 'organizationId',
  OrganizationEmailSender: 'organizationId',
  Membership: 'organizationId',
  Invitation: 'organizationId',
  ApiKey: 'organizationId',
  Subscription: 'organizationId',
  AuditEvent: 'organizationId',
  Customer: 'organizationId',
  ProductCategory: 'organizationId',
  Product: 'organizationId',
  ProductPhoto: 'organizationId',
  Order: 'organizationId',
  OrderItem: 'organizationId',
  Payment: 'organizationId',
  PurchaseCycle: 'organizationId',
  CycleProduct: 'organizationId',
  PurchaseLine: 'organizationId',
  Allocation: 'organizationId',
  WriteOff: 'organizationId',
  Delivery: 'organizationId',
  DeliveryItem: 'organizationId',
  Expense: 'organizationId',
  CycleExchange: 'organizationId',
  CurrencyRate: 'organizationId',
  PaymentConnection: 'organizationId',
  PaymentLink: 'organizationId',
  PaymentCheckout: 'organizationId',
};

const FILTERED_OPERATIONS = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
  'delete',
  'deleteMany',
]);
const UPDATE_OPERATIONS = new Set(['update', 'updateMany', 'updateManyAndReturn']);

type Args = Record<string, unknown>;
const asObject = (value: unknown): Args => (value ?? {}) as Args;

export function scopeArgs(
  operation: string,
  args: unknown,
  field: string,
  organizationId: string,
): Args {
  const input = asObject(args);
  const scope = { [field]: organizationId };
  const where = { ...asObject(input['where']), ...scope };
  // A organização de um registro nunca muda por uma atualização.
  const withoutTenant = (data: unknown): Args => {
    const copy = { ...asObject(data) };
    delete copy[field];
    return copy;
  };

  if (FILTERED_OPERATIONS.has(operation)) return { ...input, where };
  if (UPDATE_OPERATIONS.has(operation)) {
    return { ...input, where, data: withoutTenant(input['data']) };
  }
  // O próprio registro da organização é criado só pelo cliente sem escopo, no módulo identity.
  if (field !== 'id') {
    if (operation === 'create') {
      return { ...input, data: { ...asObject(input['data']), ...scope } };
    }
    if (operation === 'createMany' || operation === 'createManyAndReturn') {
      const rows = [input['data']].flat().map((row) => ({ ...asObject(row), ...scope }));
      return { ...input, data: rows };
    }
    if (operation === 'upsert') {
      return {
        ...input,
        where,
        create: { ...asObject(input['create']), ...scope },
        update: withoutTenant(input['update']),
      };
    }
  }
  // Falha fechada: uma operação nova do Prisma não passa sem escopo.
  throw new Error(`Operation "${operation}" is not allowed on a tenant model`);
}

export function createTenantPrisma(prisma: PrismaClient, context: TenantContext) {
  return prisma.$extends({
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          const field = TENANT_FIELDS[model];
          if (!field) return query(args);
          const { organizationId } = context.require();
          return query(scopeArgs(operation, args, field, organizationId) as typeof args);
        },
      },
    },
  });
}

/** Cliente Prisma que só enxerga a organização da requisição. */
export type TenantPrisma = ReturnType<typeof createTenantPrisma>;
export const TENANT_PRISMA = Symbol('TENANT_PRISMA');
