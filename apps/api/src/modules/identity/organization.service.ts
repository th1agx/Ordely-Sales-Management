import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { LOGO_MAX_BYTES, type OrganizationChanges, type OrganizationDto } from '@ordely/contracts';
import { TenantContext } from '../../infrastructure/tenant-context.js';
import { TENANT_PRISMA, type TenantPrisma } from '../../infrastructure/tenant-prisma.js';
import { ValidationFailed } from '../../infrastructure/zod.pipe.js';
import { AuditLog } from '../platform/audit-log.service.js';
import { imageTypeOf } from './image-type.js';
import { organizationSelect, toOrganizationDto } from './organization-view.js';

@Injectable()
export class OrganizationService {
  constructor(
    @Inject(TENANT_PRISMA) private readonly prisma: TenantPrisma,
    private readonly tenant: TenantContext,
    private readonly audit: AuditLog,
  ) {}

  async current(): Promise<OrganizationDto> {
    const row = await this.prisma.organization.findFirstOrThrow({ select: organizationSelect });
    return toOrganizationDto(row);
  }

  update(input: OrganizationChanges): Promise<OrganizationDto> {
    const { organizationId, userId } = this.tenant.require();
    return this.prisma.$transaction(async (tx) => {
      const before = toOrganizationDto(
        await tx.organization.findFirstOrThrow({ select: organizationSelect }),
      );
      if (input.baseCurrency && input.baseCurrency !== before.baseCurrency) {
        // Pedidos, compras e despesas já registrados estão ligados à moeda antiga.
        const recorded =
          (await tx.order.count()) +
          (await tx.purchaseLine.count()) +
          (await tx.expense.count()) +
          (await tx.cycleExchange.count());
        if (recorded > 0) {
          throw new ConflictException({
            code: 'CURRENCY_LOCKED',
            message: 'A moeda não muda depois do primeiro pedido, compra ou despesa.',
          });
        }
        // As taxas definidas eram para a moeda antiga.
        await tx.currencyRate.deleteMany({});
      }
      const organization = toOrganizationDto(
        await tx.organization.update({
          where: { id: organizationId },
          data: input,
          select: organizationSelect,
        }),
      );
      await this.audit.record(tx, {
        organizationId,
        actorUserId: userId,
        action: 'organization.updated',
        entityType: 'organization',
        entityId: organizationId,
        data: { before, after: organization },
      });
      return organization;
    });
  }

  async logo(): Promise<{ contentType: string; data: Uint8Array }> {
    const logo = await this.prisma.organizationLogo.findFirst();
    if (!logo) throw new NotFoundException();
    return logo;
  }

  /** O tipo é o que os primeiros bytes mostram, não o que o remetente declara. */
  async saveLogo(body: unknown): Promise<void> {
    const data = Buffer.isBuffer(body) ? body : undefined;
    const contentType = data && imageTypeOf(data);
    if (!data || !contentType || data.length > LOGO_MAX_BYTES) {
      throw new ValidationFailed([
        { path: 'logo', message: 'Envie uma imagem PNG, JPEG ou WebP de até 256 KB.' },
      ]);
    }
    const { organizationId } = this.tenant.require();
    const stored = { contentType, data: new Uint8Array(data) };
    await this.prisma.$transaction(async (tx) => {
      await tx.organizationLogo.upsert({
        where: { organizationId },
        create: { organizationId, ...stored },
        update: stored,
      });
      await this.record(tx, 'organization.logo_changed');
    });
  }

  async removeLogo(): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.organizationLogo.deleteMany({});
      if (count > 0) await this.record(tx, 'organization.logo_removed');
    });
  }

  private record(
    tx: Parameters<Parameters<TenantPrisma['$transaction']>[0]>[0],
    action: string,
  ): Promise<void> {
    const { organizationId, userId } = this.tenant.require();
    return this.audit.record(tx, {
      organizationId,
      actorUserId: userId,
      action,
      entityType: 'organization',
      entityId: organizationId,
    });
  }
}
