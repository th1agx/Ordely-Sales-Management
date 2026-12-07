import type { AdminStoreDto } from '@ordely/contracts';
import { describe, expect, it } from 'vitest';
import { contactUrl, health, internationalPhone, messageFor, riskOf, trialChance } from './signals';

const NOW = new Date('2026-12-07T12:00:00Z');
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

const store = (extra: Partial<AdminStoreDto> = {}): AdminStoreDto => ({
  organizationId: '00000000-0000-4000-8000-000000000000',
  name: 'Loja',
  ownerName: 'Ana Souza',
  ownerEmail: 'ana@exemplo.test',
  phone: null,
  plan: 'professional',
  status: 'active',
  mode: 'full',
  trialEndsAt: null,
  periodEndsAt: null,
  pastDueSince: null,
  createdAt: ago(90),
  people: 1,
  products: 5,
  purchaseLists: 0,
  ordersTotal: 40,
  orders30: 20,
  ordersPrevious30: 20,
  weekly: Array<number>(12).fill(0),
  lastOrderAt: ago(1),
  lastSeenAt: ago(1),
  ...extra,
});

describe('sinais do console', () => {
  it('separa quem usa, quem parou e quem nunca vendeu', () => {
    expect(health(store(), NOW)).toBe('active');
    expect(health(store({ lastOrderAt: ago(14) }), NOW)).toBe('idle');
    expect(health(store({ lastOrderAt: null }), NOW)).toBe('new');
  });

  it('dá a chance do teste pelos sinais de uso', () => {
    expect(trialChance(store({ purchaseLists: 1, people: 2 }), NOW).label).toBe('Alta');
    expect(trialChance(store(), NOW).label).toBe('Média');
    expect(trialChance(store({ ordersTotal: 0, lastSeenAt: null }), NOW)).toMatchObject({
      label: 'Baixa',
      signal: 'Ainda não criou pedido',
    });
  });

  it('aponta o risco mais grave, e nenhum para quem vai bem ou está em teste', () => {
    expect(riskOf(store(), NOW)).toBeNull();
    expect(riskOf(store({ status: 'trialing', lastOrderAt: ago(30) }), NOW)).toBeNull();
    expect(riskOf(store({ status: 'past_due', lastOrderAt: ago(30) }), NOW)?.reason).toBe(
      'past_due',
    );
    expect(riskOf(store({ orders30: 5, ordersPrevious30: 20 }), NOW)?.label).toBe(
      'Pedidos caíram 75%',
    );
  });

  it('monta a mensagem e os endereços de contato', () => {
    expect(messageFor('trial', 'Ana Souza').text).toMatch(/^Oi, Ana! /);
    expect(internationalPhone('(11) 91234-5678')).toBe('+5511912345678');
    expect(internationalPhone('123')).toBeNull();
    expect(contactUrl.whatsapp('+5511912345678', 'Oi')).toBe('https://wa.me/5511912345678?text=Oi');
    expect(contactUrl.email('a@b.test', 'Olá', 'Tudo?')).toContain('subject=Ol%C3%A1');
  });
});
