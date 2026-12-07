import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma.service.js';
import { TenantContext } from '../../infrastructure/tenant-context.js';
import { AuditLog } from '../platform/audit-log.service.js';

/**
 * Toda tabela que tem `organization_id`. Um teste confere esta lista com o banco e com a do script
 * de pedidos de titulares (LGPD): uma tabela nova que ficar de fora quebra os dois.
 */
export const EXPORT_TABLES = [
  'allocations',
  'api_keys',
  'audit_events',
  'currency_rates',
  'customers',
  'cycle_exchanges',
  'cycle_products',
  'deliveries',
  'delivery_items',
  'expenses',
  'invitations',
  'memberships',
  'order_items',
  'orders',
  'organization_email_senders',
  'organization_logos',
  'payment_checkouts',
  'payment_connections',
  'payment_links',
  'payments',
  'product_categories',
  'product_photos',
  'products',
  'purchase_cycles',
  'purchase_lines',
  'subscription_events',
  'subscriptions',
  'write_offs',
] as const;

/** Imagens ficam fora: o arquivo é de texto, e a foto de cada produto sobe de novo pela tela. */
const WITHOUT_IMAGE: Partial<Record<(typeof EXPORT_TABLES)[number], string>> = {
  organization_logos: 'organization_id, content_type, updated_at',
  product_photos: 'product_id, organization_id, content_type, updated_at',
};

/**
 * O que é segredo, e não dado da loja, não sai: hash de convite, de chave e de link, senha de app
 * e tokens do provedor cifrados, e o código do link de pagamento.
 */
const SECRET_COLUMNS = new Set(['token_hash', 'key_hash', 'secret', 'token']);

/**
 * "Exportar meus dados": tudo o que a loja registrou, num arquivo. Fica disponível mesmo com a
 * assinatura vencida, porque vencer nunca apaga nem prende os dados (PRODUCT §6.12).
 */
@Injectable()
export class DataExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContext,
    private readonly audit: AuditLog,
  ) {}

  async export(): Promise<{ filename: string; json: string }> {
    const { organizationId, userId } = this.tenant.require();
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { id: true, name: true },
    });
    const data: Record<string, unknown> = {
      exportedAt: new Date().toISOString(),
      organization: (
        await this.prisma.$queryRawUnsafe<object[]>(
          'SELECT * FROM organizations WHERE id = $1::uuid',
          organizationId,
        )
      )[0],
      // Das pessoas, só nome e e-mail: nada de senhas ou sessões.
      users: await this.prisma.$queryRawUnsafe<object[]>(
        `SELECT u.id, u.name, u.email FROM users u
         JOIN memberships m ON m.user_id = u.id WHERE m.organization_id = $1::uuid`,
        organizationId,
      ),
    };
    for (const table of EXPORT_TABLES) {
      const columns = WITHOUT_IMAGE[table] ?? '*';
      const rows = await this.prisma.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT ${columns} FROM ${table} WHERE organization_id = $1::uuid`,
        organizationId,
      );
      data[table] = rows.map((row) =>
        Object.fromEntries(Object.entries(row).filter(([name]) => !SECRET_COLUMNS.has(name))),
      );
    }
    await this.audit.record(this.prisma, {
      organizationId,
      actorUserId: userId,
      action: 'organization.exported',
      entityType: 'organization',
      entityId: organizationId,
    });
    const day = new Date().toISOString().slice(0, 10);
    const slug = organization.name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();
    return {
      filename: `ordely-${slug || 'loja'}-${day}.json`,
      // O dinheiro é bigint e não tem forma em JSON: vai como texto.
      json: JSON.stringify(data, (_key, value) =>
        typeof value === 'bigint' ? String(value) : value,
      ),
    };
  }
}
