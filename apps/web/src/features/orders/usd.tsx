'use client';

import { usdRateSchema } from '@ordely/contracts';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { usdIn, usdRateText } from './labels';

// Começa por "purchasing" para ser relida quando a loja muda a taxa.
const USD_RATE_KEY = ['purchasing', 'usd-rate'] as const;

/** O conversor para dólar com a taxa de agora; devolve `null` enquanto não houver taxa. */
export function useUsd(currency: string) {
  return usdIn(currency, useUsdRate());
}

export function useUsdRate(): string | null | undefined {
  return useQuery({
    queryKey: USD_RATE_KEY,
    queryFn: () => api.get('/currency-rates/usd', usdRateSchema),
    staleTime: 5 * 60_000,
  }).data?.rate;
}

/** A linha com a taxa do dólar usada nos valores da tela. */
export function DollarRate({
  currency,
  className = 'text-[13px] text-text-muted',
}: {
  currency: string;
  className?: string;
}) {
  const text = usdRateText(currency, useUsdRate());
  return text ? <p className={className}>Dólar: {text}</p> : null;
}

/** O valor em dólar, discreto, junto do valor na moeda do pedido (DESIGN §8). */
export function Usd({
  minor,
  currency,
  className = 'block text-xs font-normal text-text-muted',
}: {
  minor: string | bigint;
  currency: string;
  className?: string;
}) {
  const text = useUsd(currency)(minor);
  return text ? <span className={className}>{text}</span> : null;
}
