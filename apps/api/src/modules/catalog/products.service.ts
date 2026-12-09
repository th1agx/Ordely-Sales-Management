import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PHOTO_MAX_BYTES,
  type NextSkuDto,
  type ProductDto,
  type ProductInput,
  type ProductQuery,
  type ProductUpdate,
} from '@ordely/contracts';
import { formatSku, searchKey } from '@ordely/domain';
import { isUniqueViolation } from '../../infrastructure/database-errors.js';
import { inOrderOf, searchByName, sql } from '../../infrastructure/search.js';
import { TenantContext } from '../../infrastructure/tenant-context.js';
import { TENANT_PRISMA, type TenantPrisma } from '../../infrastructure/tenant-prisma.js';
import { ValidationFailed } from '../../infrastructure/zod.pipe.js';
import { imageTypeOf } from '../identity/image-type.js';
import { photoVersionOf } from './photo.js';

/**
 * Quantos números podem ser pulados: depois de uma troca de prefixo, um código novo pode
 * coincidir com um antigo ("P1" + 05 e "P" + 105).
 */
const SKU_ATTEMPTS = 200;

const include = {
  category: { select: { id: true, name: true } },
  photo: { select: { updatedAt: true } },
} as const;

interface ProductRow {
  id: string;
  number: number;
  name: string;
  sku: string;
  brand: string | null;
  description: string | null;
  category: { id: string; name: string } | null;
  estimatedCostMinor: bigint | null;
  estimatedCostCurrency: string | null;
  suggestedPriceMinor: bigint | null;
  active: boolean;
  photo: { updatedAt: Date } | null;
}

const toDto = (row: ProductRow): ProductDto => ({
  id: row.id,
  number: row.number,
  name: row.name,
  sku: row.sku,
  brand: row.brand,
  description: row.description,
  category: row.category,
  estimatedCost:
    row.estimatedCostMinor === null || row.estimatedCostCurrency === null
      ? null
      : { amountMinor: String(row.estimatedCostMinor), currency: row.estimatedCostCurrency },
  suggestedPriceMinor: row.suggestedPriceMinor === null ? null : String(row.suggestedPriceMinor),
  active: row.active,
  photoVersion: photoVersionOf(row.photo),
});

/** Campos informados, já na forma em que são gravados; os ausentes não mudam. */
function toData(input: ProductUpdate) {
  const { name, brand, description, categoryId, estimatedCost, suggestedPriceMinor } = input;
  return {
    ...(name === undefined ? {} : { name, searchName: searchKey(name) }),
    ...(brand === undefined ? {} : { brand }),
    ...(description === undefined ? {} : { description }),
    ...(categoryId === undefined ? {} : { categoryId }),
    ...(estimatedCost === undefined
      ? {}
      : {
          estimatedCostMinor: estimatedCost ? BigInt(estimatedCost.amountMinor) : null,
          estimatedCostCurrency: estimatedCost?.currency ?? null,
        }),
    ...(suggestedPriceMinor === undefined
      ? {}
      : {
          suggestedPriceMinor: suggestedPriceMinor === null ? null : BigInt(suggestedPriceMinor),
        }),
  };
}

@Injectable()
export class ProductsService {
  constructor(
    @Inject(TENANT_PRISMA) private readonly prisma: TenantPrisma,
    private readonly tenant: TenantContext,
  ) {}

  /** Sem a permissão, o custo não sai na resposta. */
  private view(row: ProductRow): ProductDto {
    const dto = toDto(row);
    return this.tenant.can('cost.read') ? dto : { ...dto, estimatedCost: null };
  }

  async list(query: ProductQuery): Promise<{ items: ProductDto[]; total: number }> {
    const { search, status, categoryId, sort, limit, offset } = query;
    const active = status === 'all' ? undefined : status === 'active';

    if (!search) {
      const where = {
        ...(active === undefined ? {} : { active }),
        ...(categoryId ? { categoryId } : {}),
      };
      const [rows, total] = await Promise.all([
        this.prisma.product.findMany({
          where,
          include,
          orderBy: [
            ...(sort === 'newest' ? [{ createdAt: 'desc' as const }] : []),
            ...(sort === 'price_desc' || sort === 'price_asc'
              ? [
                  {
                    suggestedPriceMinor: {
                      sort: sort === 'price_desc' ? ('desc' as const) : ('asc' as const),
                      nulls: 'last' as const,
                    },
                  },
                ]
              : []),
            { searchName: 'asc' },
            { id: 'asc' },
          ],
          take: limit,
          skip: offset,
        }),
        this.prisma.product.count({ where }),
      ]);
      return { items: rows.map((row) => this.view(row)), total };
    }

    const { ids, total } = await searchByName(this.prisma, {
      table: 'products',
      organizationId: this.tenant.require().organizationId,
      term: search,
      filters: [
        ...(active === undefined ? [] : [sql`active = ${active}`]),
        ...(categoryId ? [sql`category_id = ${categoryId}::uuid`] : []),
      ],
      alsoMatch: sql`starts_with(lower(sku), lower(${search}))`,
      first: sql`(lower(sku) = lower(${search}))`,
      limit,
      offset,
    });
    const rows = await this.prisma.product.findMany({ where: { id: { in: ids } }, include });
    return { items: inOrderOf(ids, rows).map((row) => this.view(row)), total };
  }

  async get(id: string): Promise<ProductDto> {
    const product = await this.prisma.product.findUnique({ where: { id }, include });
    if (!product) throw new NotFoundException();
    return this.view(product);
  }

  /** Prévia para o formulário: não reserva o número. */
  async nextSku(): Promise<NextSkuDto> {
    const { skuPrefix, nextSkuNumber } = await this.prisma.organization.findFirstOrThrow({
      select: { skuPrefix: true, nextSkuNumber: true },
    });
    return { sku: formatSku(skuPrefix, nextSkuNumber) };
  }

  /** O SKU é sempre do sistema: não vem do cliente e não muda depois. */
  async create(input: ProductInput): Promise<ProductDto> {
    const { organizationId } = this.tenant.require();
    if (input.estimatedCost && !this.tenant.can('cost.read')) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Seu perfil não informa custo.',
      });
    }
    await this.assertCategory(input.categoryId);
    const data = {
      ...toData(input),
      organizationId,
      name: input.name,
      searchName: searchKey(input.name),
    };

    for (let attempt = 0; attempt < SKU_ATTEMPTS; attempt += 1) {
      const sku = await this.takeNextSku(organizationId);
      try {
        return this.view(await this.prisma.product.create({ data: { ...data, sku }, include }));
      } catch (error) {
        // O código já existe: o próximo é tentado.
        if (!isUniqueViolation(error)) throw error;
      }
    }
    throw new ConflictException({
      code: 'SKU_UNAVAILABLE',
      message: 'Não foi possível gerar o SKU. Tente novamente.',
    });
  }

  async update(id: string, { active, ...input }: ProductUpdate): Promise<ProductDto> {
    await this.get(id);
    await this.assertCategory(input.categoryId);
    const product = await this.prisma.product.update({
      where: { id },
      data: { ...toData(input), ...(active === undefined ? {} : { active }) },
      include,
    });
    return this.view(product);
  }

  async photo(id: string): Promise<{ contentType: string; data: Uint8Array }> {
    const photo = await this.prisma.productPhoto.findUnique({ where: { productId: id } });
    if (!photo) throw new NotFoundException();
    return photo;
  }

  /** O tipo é o que os primeiros bytes mostram, não o que o remetente declara. */
  async savePhoto(id: string, body: unknown): Promise<ProductDto> {
    await this.get(id);
    const data = Buffer.isBuffer(body) ? body : undefined;
    const contentType = data && imageTypeOf(data);
    if (!data || !contentType || data.length > PHOTO_MAX_BYTES) {
      throw new ValidationFailed([
        { path: 'photo', message: 'Envie uma imagem PNG, JPEG ou WebP de até 256 KB.' },
      ]);
    }
    const { organizationId } = this.tenant.require();
    const stored = { contentType, data: new Uint8Array(data) };
    await this.prisma.productPhoto.upsert({
      where: { productId: id },
      create: { productId: id, organizationId, ...stored },
      update: stored,
    });
    return this.get(id);
  }

  async removePhoto(id: string): Promise<ProductDto> {
    await this.get(id);
    await this.prisma.productPhoto.deleteMany({ where: { productId: id } });
    return this.get(id);
  }

  /**
   * O incremento é uma atualização atômica fora de transação: criações simultâneas recebem
   * números diferentes e um número gasto nunca volta.
   */
  private async takeNextSku(organizationId: string): Promise<string> {
    const { skuPrefix, nextSkuNumber } = await this.prisma.organization.update({
      where: { id: organizationId },
      data: { nextSkuNumber: { increment: 1 } },
      select: { skuPrefix: true, nextSkuNumber: true },
    });
    return formatSku(skuPrefix, nextSkuNumber - 1);
  }

  private async assertCategory(categoryId: string | null | undefined): Promise<void> {
    if (!categoryId) return;
    const category = await this.prisma.productCategory.findUnique({ where: { id: categoryId } });
    if (category) return;
    throw new ValidationFailed([{ path: 'categoryId', message: 'Categoria não encontrada.' }]);
  }
}
