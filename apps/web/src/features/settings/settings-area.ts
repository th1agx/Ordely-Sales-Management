export type SettingsArea = 'identidade' | 'operacao' | 'integracoes';

const AREAS: readonly string[] = ['identidade', 'operacao', 'integracoes'];

/**
 * A área da aba Loja pedida pelo endereço (`?area=`). Quem volta da autorização do Mercado Pago
 * (`?mercadopago=`) cai nas integrações. Sem pedido, ou com um desconhecido, vale a identidade.
 */
export function settingsArea(params: { get: (name: string) => string | null }): SettingsArea {
  if (params.get('mercadopago')) return 'integracoes';
  const area = params.get('area');
  return area && AREAS.includes(area) ? (area as SettingsArea) : 'identidade';
}
