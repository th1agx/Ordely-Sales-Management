import type { AcquisitionState, FinancialStatus, FulfillmentStatus } from '@ordely/domain';

export type StatusTone = 'faint' | 'outline' | 'warning' | 'half' | 'ready' | 'success' | 'danger';

const fulfillment: Record<FulfillmentStatus, [string, StatusTone]> = {
  draft: ['Rascunho', 'outline'],
  awaiting_purchase: ['Aguardando compra', 'warning'],
  partially_fulfilled: ['Parcialmente atendido', 'half'],
  ready_for_delivery: ['Pronto para entrega', 'ready'],
  delivered: ['Entregue', 'success'],
  cancelled: ['Cancelado', 'faint'],
};

const financial: Record<FinancialStatus, [string, StatusTone]> = {
  pending: ['Pendente', 'faint'],
  partially_paid: ['Parcialmente pago', 'warning'],
  paid: ['Pago', 'success'],
  refunded: ['Estornado', 'faint'],
};

const acquisition: Record<AcquisitionState, [string, StatusTone]> = {
  not_bought: ['Não comprado', 'faint'],
  partially_bought: ['Parcial', 'half'],
  bought: ['Comprado', 'success'],
  unavailable: ['Indisponível', 'danger'],
};

export function StatusDot({ tone }: { tone: StatusTone }) {
  return <span aria-hidden className="status-dot shrink-0" data-tone={tone} />;
}

function Indicator({ label, tone }: { label: string; tone: StatusTone }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap align-middle text-xs text-text-muted">
      <StatusDot tone={tone} />
      {label}
    </span>
  );
}

export function FulfillmentIndicator({ status }: { status: FulfillmentStatus }) {
  const [label, tone] = fulfillment[status];
  return <Indicator label={label} tone={tone} />;
}

export function FinancialIndicator({ status }: { status: FinancialStatus }) {
  const [label, tone] = financial[status];
  return <Indicator label={label} tone={tone} />;
}

export function AcquisitionIndicator({ state }: { state: AcquisitionState }) {
  const [label, tone] = acquisition[state];
  return <Indicator label={label} tone={tone} />;
}
