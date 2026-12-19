import type { AcquisitionStateDto, CycleDto, CycleRowDto, DemandDto } from '@ordely/contracts';
import { planAllocation, searchKey } from '@ordely/domain';

export type ListFilter = 'missing' | 'partial' | 'bought' | 'unavailable' | 'all';

export const LIST_FILTERS: Record<
  ListFilter,
  { label: string; slug: string; match: (row: CycleRowDto) => boolean }
> = {
  missing: {
    label: 'Falta comprar',
    slug: '',
    match: (row) => !row.unavailable && row.missing > 0,
  },
  partial: {
    label: 'Comprados em parte',
    slug: 'parcial',
    match: (row) => row.state === 'partially_bought',
  },
  bought: { label: 'Comprados', slug: 'comprado', match: (row) => row.state === 'bought' },
  unavailable: { label: 'Indisponíveis', slug: 'indisponivel', match: (row) => row.unavailable },
  all: { label: 'Todos', slug: 'todos', match: () => true },
};

/** As situações que viram aba: a escolhida, Todos e as que têm algum produto. */
export const filterTabs = (rows: readonly CycleRowDto[], chosen: ListFilter) =>
  (Object.keys(LIST_FILTERS) as ListFilter[])
    .map((value) => ({
      value,
      label: LIST_FILTERS[value].label,
      count: rows.filter(LIST_FILTERS[value].match).length,
    }))
    .filter(({ value, count }) => value === chosen || value === 'all' || count > 0);

export const STATE_LABELS: Record<AcquisitionStateDto, string> = {
  not_bought: 'Não comprado',
  partially_bought: 'Parcial',
  bought: 'Comprado',
  unavailable: 'Indisponível',
};

/** Busca por produto, SKU ou nome de quem espera. */
export function matchesSearch(row: CycleRowDto, term: string): boolean {
  const key = searchKey(term);
  if (!key) return true;
  const text = [row.name, row.sku, ...row.demands.map((demand) => demand.customerName)].join(' ');
  return searchKey(text).includes(key);
}

/**
 * Quem espera o produto: "João 2, Maria 1". Quando o mesmo primeiro nome se repete, o número
 * do pedido separa um do outro: "Ana #1: 1, Ana #8: 2".
 */
export function waitingFor(row: CycleRowDto): string {
  const waiting = row.demands.filter((demand) => demand.inCycle && demand.pending > 0);
  const first = (demand: DemandDto) => demand.customerName.split(' ')[0]!;
  return waiting
    .map((demand) =>
      waiting.filter((other) => first(other) === first(demand)).length > 1
        ? `${first(demand)} #${demand.orderNumber}: ${demand.pending}`
        : `${first(demand)} ${demand.pending}`,
    )
    .join(', ');
}

export function byCategory(rows: readonly CycleRowDto[]): [string, CycleRowDto[]][] {
  const groups = new Map<string, CycleRowDto[]>();
  for (const row of rows) {
    const name = row.categoryName ?? 'Sem categoria';
    groups.set(name, [...(groups.get(name) ?? []), row]);
  }
  return [...groups].sort(([a], [b]) =>
    a === 'Sem categoria' ? 1 : b === 'Sem categoria' ? -1 : a.localeCompare(b, 'pt-BR'),
  );
}

export interface PreviewLine {
  demand: DemandDto;
  receives: number;
  stillPending: number;
}

/** O que ainda falta comprar, em texto para enviar a quem vai às compras. */
export function missingText(cycle: Pick<CycleDto, 'name' | 'rows'>): string {
  const missing = cycle.rows.filter(LIST_FILTERS.missing.match);
  return [
    `${cycle.name}: ${missing.length > 0 ? 'falta comprar' : 'não falta comprar nada'}`,
    '',
    ...missing.map((row) => `${row.missing}x ${row.name}`),
  ]
    .join('\n')
    .trim();
}

/** Quem recebe se a compra for registrada, pela mesma regra do servidor (PRODUCT §6.6). */
export function previewPurchase(demands: readonly DemandDto[], quantity: number) {
  const waiting = demands.filter((demand) => demand.inCycle && demand.pending > 0);
  const plan = new Map(
    planAllocation(
      waiting.map((demand) => ({
        itemId: demand.itemId,
        orderNumber: demand.orderNumber,
        confirmedAt: new Date(demand.confirmedAt),
        pendingQuantity: demand.pending,
      })),
      quantity,
    ).map((allocation) => [allocation.itemId, allocation.quantity]),
  );
  const lines: PreviewLine[] = waiting.map((demand) => {
    const receives = plan.get(demand.itemId) ?? 0;
    return { demand, receives, stillPending: demand.pending - receives };
  });
  const used = lines.reduce((sum, line) => sum + line.receives, 0);
  return { lines, surplus: quantity - used };
}

/** Texto digitado ("5,43") no formato que a API espera ("5.43"); `null` se não for uma taxa. */
export function parseRateInput(text: string): string | null {
  const value = text.trim().replace(',', '.');
  return /^\d{1,10}(\.\d{1,10})?$/.test(value) && /[1-9]/.test(value) ? value : null;
}
