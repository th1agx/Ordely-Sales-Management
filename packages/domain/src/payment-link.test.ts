import { describe, expect, it } from 'vitest';
import {
  infinitePayHandle,
  linkAmount,
  linkRefusal,
  providerPaymentMethod,
  tonLinkUrl,
} from './payment-link.js';

const open = { revoked: false, lifecycle: 'confirmed' as const, balanceMinor: 5000n };

describe('link de pagamento', () => {
  it('aceita pagamento de pedido confirmado com saldo', () => {
    expect(linkRefusal(open)).toBeNull();
  });

  it('recusa link revogado, rascunho, cancelado, quitado e saldo abaixo de R$ 1', () => {
    expect(linkRefusal({ ...open, revoked: true })).toBe('revoked');
    expect(linkRefusal({ ...open, lifecycle: 'draft' })).toBe('draft');
    expect(linkRefusal({ ...open, lifecycle: 'cancelled' })).toBe('cancelled');
    expect(linkRefusal({ ...open, balanceMinor: 0n })).toBe('paid');
    expect(linkRefusal({ ...open, balanceMinor: 99n })).toBe('below_minimum');
  });

  it('cobra o sinal fixo, mas nunca mais que o saldo', () => {
    expect(linkAmount(5000n, null)).toBe(5000n);
    expect(linkAmount(5000n, 2000n)).toBe(2000n);
    expect(linkAmount(1500n, 2000n)).toBe(1500n);
  });

  it('traduz a forma de pagamento de cada provedor', () => {
    expect(providerPaymentMethod('mercadopago', { type: 'bank_transfer', method: 'pix' })).toBe(
      'pix',
    );
    expect(providerPaymentMethod('mercadopago', { type: 'credit_card', method: 'visa' })).toBe(
      'card',
    );
    expect(providerPaymentMethod('mercadopago', { type: 'ticket', method: 'bolbradesco' })).toBe(
      'other',
    );
    expect(providerPaymentMethod('infinitepay', { type: 'pix' })).toBe('pix');
    expect(providerPaymentMethod('infinitepay', { type: 'credit_card' })).toBe('card');
  });

  it('aceita a InfiniteTag com ou sem "$"', () => {
    expect(infinitePayHandle(' $minhaloja ')).toBe('minhaloja');
    expect(infinitePayHandle('loja.da_ana-1')).toBe('loja.da_ana-1');
    expect(infinitePayHandle('com espaço')).toBeNull();
    expect(infinitePayHandle('$')).toBeNull();
  });
});

describe('Ton: link colado do app dele (PRODUCT §6.15)', () => {
  it('accepts only https addresses of Ton and Stone', () => {
    expect(tonLinkUrl('  https://Link.Ton.com.br/abc?x=1 ')).toBe(
      'https://link.ton.com.br/abc?x=1',
    );
    expect(tonLinkUrl('https://ton.com.br/abc')).toBe('https://ton.com.br/abc');
    for (const refused of [
      '',
      'http://ton.com.br/abc',
      'https://ton.com.br.evil.com/abc',
      'https://evilton.com.br/abc',
      'https://ton.com.br@evil.com/abc',
      'https://evil.com/?u=https://ton.com.br',
    ]) {
      expect(tonLinkUrl(refused)).toBeNull();
    }
  });

  it('stops a link whose fixed amount is above what is still due', () => {
    expect(linkRefusal({ ...open, externalMinor: 5000n })).toBeNull();
    expect(linkRefusal({ ...open, externalMinor: 5001n })).toBe('outdated');
    expect(linkRefusal({ ...open, balanceMinor: 0n, externalMinor: 5000n })).toBe('paid');
  });
});
