import { catalogToDto } from '@ordely/contracts';
import { DEFAULT_CATALOG } from '@ordely/domain';
import { describe, expect, it } from 'vitest';
import { firstCharge, planAction, reais, standing } from './standing';

const now = new Date('2026-12-05T12:00:00Z');
const base = {
  plan: 'professional' as const,
  planName: 'Profissional',
  status: 'pilot' as const,
  priceMonthlyMinor: '5900',
  trialEndsAt: null,
  periodEndsAt: null,
  readOnlyFrom: null,
  catalog: catalogToDto(DEFAULT_CATALOG),
};

describe('reais', () => {
  it('omite os centavos redondos', () => {
    expect(reais(5_900n)).toMatch(/^R\$\s59$/);
    expect(reais('2416')).toMatch(/^R\$\s24,16$/);
  });
});

describe('situação da assinatura', () => {
  it('gratuita diz que não há cartão', () => {
    expect(standing(base, now)).toMatchObject({ label: 'Sem cobrança', tone: 'neutral' });
    expect(standing(base, now).detail).toContain('Nenhum cartão');
  });

  it('em teste mostra os dias que faltam e a primeira cobrança', () => {
    const result = standing(
      { ...base, status: 'trialing', trialEndsAt: '2026-12-15T12:00:00Z' },
      now,
    );
    expect(result.label).toBe('Em teste');
    expect(result.detail).toContain('Faltam 10 dias.');
    expect(result.detail).toMatch(/primeira cobrança, de R\$\s59/);
  });

  it('em dia mostra a próxima cobrança', () => {
    const result = standing(
      { ...base, status: 'active', periodEndsAt: '2027-01-05T12:00:00Z' },
      now,
    );
    expect(result.tone).toBe('ok');
    expect(result.detail).toMatch(/^Próxima cobrança em .+: R\$\s59/);
  });

  it('atrasada avisa quando a loja fica só para consulta', () => {
    const result = standing(
      { ...base, status: 'past_due', readOnlyFrom: '2026-12-09T12:00:00Z' },
      now,
    );
    expect(result.tone).toBe('danger');
    expect(result.detail).toContain('só para consulta');
  });

  it('cancelada separa o acesso que resta do somente leitura', () => {
    const open = standing(
      { ...base, status: 'canceled', periodEndsAt: '2026-12-20T12:00:00Z' },
      now,
    );
    const closed = standing(
      { ...base, status: 'canceled', periodEndsAt: '2026-11-20T12:00:00Z' },
      now,
    );
    expect(open.detail).toMatch(/^Acesso completo até/);
    expect(closed.detail).toMatch(/^A loja está só para consulta/);
  });
});

describe('botão de cada plano', () => {
  it('quem não assina assina; quem assina troca ou fica', () => {
    expect(planAction({ plan: 'professional', status: 'pilot' }, 'essential')).toBe('subscribe');
    expect(planAction({ plan: 'professional', status: 'canceled' }, 'professional')).toBe(
      'subscribe',
    );
    expect(planAction({ plan: 'professional', status: 'active' }, 'professional')).toBe('current');
    expect(planAction({ plan: 'professional', status: 'trialing' }, 'team')).toBe('change');
  });
});

describe('primeira cobrança', () => {
  it('quem começa ganha 14 dias de teste', () => {
    const charge = firstCharge(base, 'team', 'monthly', now);
    expect(charge).toEqual({
      amountMinor: 17_900n,
      date: new Date('2026-12-19T12:00:00Z'),
      trial: true,
    });
  });

  it('a troca vale na próxima cobrança, pelo período escolhido', () => {
    const charge = firstCharge(
      { ...base, status: 'active', periodEndsAt: '2027-01-05T12:00:00Z' },
      'essential',
      'annual',
      now,
    );
    expect(charge).toEqual({
      amountMinor: 39_000n,
      date: new Date('2027-01-05T12:00:00Z'),
      trial: false,
    });
  });

  it('quem estava cancelado paga ao assinar', () => {
    expect(firstCharge({ ...base, status: 'canceled' }, 'essential', 'monthly', now).date).toEqual(
      now,
    );
  });
});
