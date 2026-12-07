import type { OrderDto, PaymentLinkDto } from '@ordely/contracts';
import { describe, expect, it } from 'vitest';
import { depositOptions, linkAvailable, linkDisplay, paymentLinkText } from './payment-link';
import { usdIn, usdRateText } from './labels';

const order = {
  number: 12,
  currency: 'BRL',
  lifecycle: 'confirmed',
  customer: { id: 'c', name: 'João Silva', phone: null, whatsapp: '+5545999887766' },
  totalMinor: '9000',
  paidMinor: '3000',
} as unknown as OrderDto;

const link: PaymentLinkDto = {
  url: 'https://ordely.app/p/abc',
  provider: 'infinitepay',
  amountMinor: null,
  createdAt: '2026-12-04T12:00:00.000Z',
  createdByName: 'Ana',
};

describe('payment link (PRODUCT §6.15)', () => {
  it('is offered only for confirmed orders in reais with at least R$ 1,00 due', () => {
    expect(linkAvailable(order)).toBe(true);
    expect(linkAvailable({ ...order, lifecycle: 'draft' })).toBe(false);
    expect(linkAvailable({ ...order, currency: 'USD' })).toBe(false);
    expect(linkAvailable({ ...order, paidMinor: '8950' })).toBe(false);
    expect(linkAvailable({ ...order, paidMinor: '8900' })).toBe(true);
  });

  it('writes the message with the amount the link charges', () => {
    const text = paymentLinkText(order, { name: 'Loja da Ana' }, link);
    expect(text).toContain('Olá, João.');
    expect(text).toContain('pedido #12 na Loja da Ana');
    expect(text).toMatch(/R\$\s60,00/);
    expect(text.endsWith(link.url)).toBe(true);
    expect(paymentLinkText(order, { name: 'X' }, { ...link, amountMinor: '2000' })).toMatch(
      /R\$\s20,00/,
    );
  });

  it('adds the amount in dollars when there is a rate', () => {
    const text = paymentLinkText(order, { name: 'X' }, link, usdIn('BRL', '5')('6000'));
    expect(text).toMatch(/R\$\s60,00, ≈ US\$\s12,00/);
    expect(usdIn('BRL', null)('6000')).toBeNull();
    expect(usdIn('USD', '5')('6000')).toBeNull();
    expect(usdRateText('BRL', '5.4321')).toMatch(/^US\$\s1,00 = R\$\s5,4321$/);
    expect(usdRateText('BRL', null)).toBeNull();
  });

  it('suggests deposits in whole reais that fit the link', () => {
    expect(depositOptions(30_000n)).toEqual([
      { label: '30%', amount: 9_000n },
      { label: '50%', amount: 15_000n },
    ]);
    expect(depositOptions(1_050n).map((option) => option.amount)).toEqual([300n, 500n]);
    expect(depositOptions(150n)).toEqual([]);
  });

  it('shows the address without the protocol', () => {
    expect(linkDisplay('https://ordely.app/p/Ab3k')).toBe('ordely.app/p/Ab3k');
  });
});
