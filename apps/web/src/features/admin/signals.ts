/** As regras do console, visíveis e testadas: o que cada loja está fazendo e o que dizer a ela. */
import type { AdminContactInput, AdminStoreDto } from '@ordely/contracts';
import type { StatusTone } from '@/components/ui/status-indicator';
import { whatsappUrl } from '@/features/orders/share';

const DAY_MS = 86_400_000;
/** Loja parada: sem pedido novo há estes dias (ADMIN_CONSOLE §6). */
export const IDLE_DAYS = 14;

export const daysSince = (iso: string | null, now: Date) =>
  iso === null ? null : Math.floor((now.getTime() - Date.parse(iso)) / DAY_MS);

export const daysUntil = (iso: string | null, now: Date) =>
  iso === null ? null : Math.max(0, Math.ceil((Date.parse(iso) - now.getTime()) / DAY_MS));

export type Health = 'active' | 'idle' | 'new';
export const healthLabels: Record<Health, [string, StatusTone]> = {
  active: ['Usando', 'success'],
  idle: ['Parada', 'warning'],
  new: ['Sem pedido', 'faint'],
};

/** Pelo uso, não pela assinatura. */
export function health(store: AdminStoreDto, now: Date): Health {
  const last = daysSince(store.lastOrderAt, now);
  if (last === null) return 'new';
  return last >= IDLE_DAYS ? 'idle' : 'active';
}

export type Chance = { label: string; tone: StatusTone; signal: string };

/**
 * A chance de um teste virar assinatura. Quatro sinais, um ponto cada: usou o sistema nos últimos
 * 7 dias, criou 10 pedidos, montou lista de compras e chamou outra pessoa. Não é previsão.
 */
export function trialChance(store: AdminStoreDto, now: Date): Chance {
  const seen = daysSince(store.lastSeenAt, now);
  const points = [
    seen !== null && seen < 7,
    store.ordersTotal >= 10,
    store.purchaseLists > 0,
    store.people > 1,
  ].filter(Boolean).length;
  const signal =
    store.ordersTotal === 0
      ? 'Ainda não criou pedido'
      : seen === null || seen >= 7
        ? 'Sem acesso há mais de 7 dias'
        : store.purchaseLists > 0
          ? 'Já montou lista de compras'
          : 'Ainda não montou lista de compras';
  if (points >= 3) return { label: 'Alta', tone: 'success', signal };
  if (points === 2) return { label: 'Média', tone: 'warning', signal };
  return { label: 'Baixa', tone: 'danger', signal };
}

export interface Risk {
  reason: AdminContactInput['reason'];
  label: string;
  tone: StatusTone;
}

/** Por que uma loja pode estar de saída, do mais grave ao menos. Testes têm a tela deles. */
export function riskOf(store: AdminStoreDto, now: Date): Risk | null {
  if (store.status === 'canceled') {
    return { reason: 'canceled', label: 'Assinatura cancelada', tone: 'danger' };
  }
  if (store.status === 'past_due') {
    return { reason: 'past_due', label: 'Pagamento atrasado', tone: 'danger' };
  }
  if (store.status === 'trialing') return null;
  if (health(store, now) === 'idle') {
    return {
      reason: 'idle',
      label: `Sem pedido há ${daysSince(store.lastOrderAt, now)} dias`,
      tone: 'warning',
    };
  }
  if (store.ordersPrevious30 >= 10 && store.orders30 * 2 <= store.ordersPrevious30) {
    const drop = Math.round((1 - store.orders30 / store.ordersPrevious30) * 100);
    return { reason: 'idle', label: `Pedidos caíram ${drop}%`, tone: 'warning' };
  }
  return null;
}

const messages: Record<AdminContactInput['reason'], { subject: string; text: string }> = {
  trial: {
    subject: 'Seu teste da Ordely está acabando',
    text: 'Seu teste grátis está perto do fim. Quer ajuda para escolher o plano? Seus pedidos e clientes continuam aqui.',
  },
  past_due: {
    subject: 'O pagamento da Ordely está em aberto',
    text: 'Vi que o pagamento deste mês ainda não entrou. Precisa de ajuda para regularizar?',
  },
  canceled: {
    subject: 'Podemos ajudar?',
    text: 'Sua assinatura foi cancelada. Faltou alguma coisa na Ordely? Sua opinião ajuda muito.',
  },
  idle: {
    subject: 'Como estão as vendas?',
    text: 'Notei que a loja tem usado menos a Ordely. Posso ajudar com alguma coisa?',
  },
};

export function messageFor(reason: AdminContactInput['reason'], ownerName: string | null) {
  const first = ownerName?.trim().split(/\s+/)[0];
  const { subject, text } = messages[reason];
  return { subject, text: `Oi${first ? `, ${first}` : ''}! ${text}` };
}

/** O telefone da loja pode ter sido digitado sem o código do país. */
export function internationalPhone(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (phone.trim().startsWith('+')) return `+${digits}`;
  return digits.length === 10 || digits.length === 11 ? `+55${digits}` : null;
}

export const contactUrl = {
  email: (to: string, subject: string, text: string) =>
    `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`,
  whatsapp: (phone: string, text: string) => whatsappUrl(phone, text),
};
