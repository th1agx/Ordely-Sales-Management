import { Injectable } from '@nestjs/common';
import { catalogFromDto, planCatalogSchema } from '@ordely/contracts';
import { DEFAULT_CATALOG, type PlanCatalog } from '@ordely/domain';
import { PrismaService } from '../../infrastructure/prisma.service.js';

/** Lido a cada requisição de loja, então fica um tempo na memória. */
const FRESH_MS = 30_000;
let cached: { catalog: PlanCatalog; at: number } | undefined;

/** Quem grava o catálogo chama; as outras instâncias o releem em até 30 segundos. */
export const forgetPlanCatalog = () => {
  cached = undefined;
};

export async function loadPlanCatalog(
  prisma: Pick<PrismaService, 'planSettings'>,
): Promise<PlanCatalog> {
  if (cached && Date.now() - cached.at < FRESH_MS) return cached.catalog;
  const row = await prisma.planSettings.findUnique({ where: { id: 1 } });
  // Um conteúdo que o código atual não entende não tranca ninguém: valem os valores dele.
  const stored = row ? planCatalogSchema.safeParse(row.catalog) : undefined;
  const catalog = stored?.success ? catalogFromDto(stored.data) : DEFAULT_CATALOG;
  cached = { catalog, at: Date.now() };
  return catalog;
}

/** Para os módulos de loja, que não recebem o cliente sem escopo. */
@Injectable()
export class PlanCatalogReader {
  constructor(private readonly prisma: PrismaService) {}

  load() {
    return loadPlanCatalog(this.prisma);
  }
}
