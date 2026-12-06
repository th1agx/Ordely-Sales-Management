import { describe, expect, it } from 'vitest';
import { settingsArea } from './settings-area';

const area = (search: string) => settingsArea(new URLSearchParams(search));

describe('settingsArea', () => {
  it('abre na identidade quando o endereço não pede outra área', () => {
    expect(area('')).toBe('identidade');
    expect(area('area=nada')).toBe('identidade');
  });

  it('abre a área pedida no endereço', () => {
    expect(area('area=operacao')).toBe('operacao');
    expect(area('area=integracoes')).toBe('integracoes');
  });

  it('leva quem volta do Mercado Pago às integrações', () => {
    expect(area('mercadopago=conectado')).toBe('integracoes');
    expect(area('mercadopago=erro')).toBe('integracoes');
  });
});
