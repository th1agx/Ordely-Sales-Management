import type { OrderDto } from '@ordely/contracts';
import { describe, expect, it } from 'vitest';
import { NO_DISCOUNT, discountInput, problemWith, totalsOf } from './form-values';
import { describeEvent } from './history';
import { balanceText, orderSummaryText, whatsappUrl } from './share';

const item = {
  key: 'a',
  productId: 'p',
  name: 'Fone',
  sku: 'P01',
  quantity: 2,
  unitPriceMinor: 5_000n,
  minimum: 1,
};

describe('order form', () => {
  it('computes the totals with an amount or a percentage', () => {
    expect(totalsOf([item], { ...NO_DISCOUNT, amountMinor: 1_000n })?.totalMinor).toBe(9_000n);
    const percent = { ...NO_DISCOUNT, kind: 'percent' as const, percent: '10,5' };
    expect(totalsOf([item], percent)?.totalMinor).toBe(8_950n);
    expect(discountInput(percent)).toEqual({ type: 'percent', basisPoints: 1_050 });
    expect(discountInput(NO_DISCOUNT)).toBeNull();
  });

  it('says what is missing, in order', () => {
    const base = {
      customerId: 'c',
      items: [item],
      discount: NO_DISCOUNT,
      advanceMinor: 0n,
      draft: false,
    };
    expect(problemWith(base)).toBeNull();
    expect(problemWith({ ...base, customerId: undefined })?.message).toContain('cliente');
    expect(problemWith({ ...base, items: [] })?.message).toContain('produto');
    expect(problemWith({ ...base, items: [{ ...item, unitPriceMinor: 0n }] })?.message).toContain(
      'preço',
    );
    expect(
      problemWith({ ...base, discount: { ...NO_DISCOUNT, kind: 'percent', percent: '101' } })
        ?.message,
    ).toContain('percentual');
    expect(problemWith({ ...base, items: [{ ...item, unitPriceMinor: 0n }] })?.field).toBe('price');
    expect(problemWith({ ...base, advanceMinor: 10_001n })?.message).toContain('adiantamento');
    expect(problemWith({ ...base, advanceMinor: 1n, draft: true })?.message).toContain('rascunho');
  });
});

const order = {
  number: 12,
  currency: 'BRL',
  lifecycle: 'confirmed',
  customer: { id: 'c', name: 'João Silva', phone: null, whatsapp: '+5545999887766' },
  items: [{ quantity: 2, productName: 'Fone', subtotalMinor: '10000' }],
  discountMinor: '1000',
  feeMinor: '0',
  totalMinor: '9000',
  paidMinor: '3000',
} as unknown as OrderDto;

// A moeda é separada do número por um espaço inquebrável.
const plain = (text: string) => text.replaceAll('\u00a0', ' ');

const store = { name: 'Loja da Ana', messageGreeting: null, messageFooter: null };

describe('sharing', () => {
  it('writes the order summary', () => {
    expect(plain(orderSummaryText(order, store))).toBe(
      [
        'Olá, João. Pedido #12 na Loja da Ana:',
        '',
        '2x Fone - R$ 100,00',
        'Desconto - R$ 10,00',
        '',
        '*Total: R$ 90,00*',
        'Pago: R$ 30,00',
        'Saldo: R$ 60,00',
      ].join('\n'),
    );
  });

  it('shows each amount in dollars, the rate and the total to pay in reais', () => {
    const text = plain(orderSummaryText(order, store, '5'));
    expect(text).toContain('2x Fone - R$ 100,00 (≈ US$ 20,00)');
    expect(text).toContain('*Total: R$ 90,00* (≈ US$ 18,00)');
    expect(text).toContain('Dólar: US$ 1,00 = R$ 5,00. O pagamento é em reais.');
  });

  it('shows the fee on its own line', () => {
    const text = plain(orderSummaryText({ ...order, feeMinor: '800' }, store));
    expect(text).toContain('Taxa - R$ 8,00');
  });

  it('lists the open orders of a customer', () => {
    const text = plain(
      balanceText(
        'João Silva',
        [{ ...order, itemCount: 1, units: 2, allocatedUnits: 0, deliveredUnits: 0, preview: [] }],
        store,
        '6000',
      ),
    );
    expect(text).toContain('#12: total R$ 90,00, saldo R$ 60,00');
    expect(text).toContain('Saldo total: R$ 60,00');
  });

  it('uses the greeting and the footer of the store', () => {
    const text = orderSummaryText(order, {
      ...store,
      messageGreeting: 'Oi, {nome}!',
      messageFooter: 'Pix: loja@teste.dev',
    });
    expect(text.startsWith('Oi, João! Pedido #12 na Loja da Ana:')).toBe(true);
    expect(text.endsWith('\n\nPix: loja@teste.dev')).toBe(true);
  });

  it('opens WhatsApp with the number when it is international', () => {
    expect(whatsappUrl('+5545999887766', 'a b')).toBe('https://wa.me/5545999887766?text=a%20b');
    expect(whatsappUrl('30251000', 'x')).toBe('https://wa.me/?text=x');
  });
});

describe('history', () => {
  it('describes what changed', () => {
    const text = plain(
      describeEvent(
        {
          id: 'e',
          action: 'order.updated',
          actorName: 'Ana',
          occurredAt: '2026-11-28T12:00:00.000Z',
          data: {
            changed: [
              {
                name: 'Fone',
                quantity: { from: 2, to: 4 },
                unitPriceMinor: { from: '5000', to: '5000' },
              },
            ],
            totalMinor: { from: '10000', to: '20000' },
          },
        },
        'BRL',
      ),
    );
    expect(text).toBe(
      'Pedido alterado: Fone: quantidade de 2 para 4; total de R$ 100,00 para R$ 200,00',
    );
  });

  it('tells when a payment by link did not enter the order, and when it was resolved', () => {
    const event = (action: string) =>
      plain(
        describeEvent(
          {
            id: 'e',
            action,
            actorName: null,
            occurredAt: '2026-12-05T12:00:00.000Z',
            data: { provider: 'infinitepay', providerPaymentId: 'nsu-9', amountMinor: '10000' },
          },
          'BRL',
        ),
      );
    expect(event('payment_link.unapplied')).toBe(
      'Pagamento de R$ 100,00 pelo link não entrou no pedido: estava cancelado ou quitado',
    );
    expect(event('payment_link.unapplied_resolved')).toBe(
      'Pagamento de R$ 100,00 pelo link marcado como resolvido',
    );
  });
});
