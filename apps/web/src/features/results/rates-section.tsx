'use client';

import type { CurrencyRatesDto } from '@ordely/contracts';
import {
  type CurrencyCode,
  type RateSource,
  SUPPORTED_CURRENCIES,
  isMarkupPercent,
} from '@ordely/domain';
import { useMutation, useQuery } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { parseRateInput } from '@/features/purchasing/list-logic';
import { useRefreshPurchasing } from '@/features/purchasing/refresh';
import { QueryState, Section } from '@/features/settings/section';
import { RATES_KEY, resultsApi } from './api';
import { localRate, rateSetting, rateStatus, sourceOptions } from './rates-logic';

const names = new Intl.DisplayNames('pt-BR', { type: 'currency' });

export function RatesSection({ base }: { base: CurrencyCode }) {
  const rates = useQuery({ queryKey: RATES_KEY, queryFn: resultsApi.rates });
  return (
    <Section title="Taxas de câmbio" description="Usadas para converter compras e vendas.">
      <p className="border-b border-border pb-3 text-xs text-text-muted">
        Sugestão para compras, despesas e estimativas dos pedidos. Comercial e turismo seguem a
        cotação do dia e se atualizam sozinhas; a margem cobre spread e IOF. O padrão é a comercial;
        sem cotação, vale a última taxa usada. Compras e despesas já registradas não mudam.
      </p>
      {rates.data ? (
        <ul className="divide-y divide-border">
          {SUPPORTED_CURRENCIES.filter((code) => code !== base).map((code) => (
            <RateRow key={code} code={code} base={base} rates={rates.data} />
          ))}
        </ul>
      ) : (
        <QueryState error={rates.error} onRetry={() => rates.refetch()} />
      )}
    </Section>
  );
}

function RateRow({
  code,
  base,
  rates,
}: {
  code: CurrencyCode;
  base: CurrencyCode;
  rates: CurrencyRatesDto;
}) {
  const notify = useToast();
  const refresh = useRefreshPurchasing();
  const setting = rateSetting(code, base, rates);
  const savedSource = setting.source;
  const savedRate = localRate(setting.rate);
  const savedMargin = setting.markupPercent !== '0' ? localRate(setting.markupPercent) : '';
  const [source, setSource] = useState<RateSource>(savedSource);
  const [text, setText] = useState(savedRate);
  const [margin, setMargin] = useState(savedMargin);
  const [problem, setProblem] = useState<string>();
  const save = useMutation({
    mutationFn: resultsApi.setRate,
    onSuccess: async () => {
      await refresh();
      notify('Taxa salva.');
    },
  });
  const manual = source === 'manual';
  const changed = source !== savedSource || (manual ? text !== savedRate : margin !== savedMargin);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (manual) {
      const rate = text.trim() ? parseRateInput(text) : null;
      const invalid = Boolean(text.trim()) && !rate;
      setProblem(invalid ? 'Informe uma taxa como 5,43.' : undefined);
      if (!invalid) save.mutate({ currency: code, source, rate });
      return;
    }
    const markupPercent = margin.trim().replace(',', '.') || '0';
    const invalid = !isMarkupPercent(markupPercent);
    setProblem(invalid ? 'Informe uma margem de 0 a 100%, como 4 ou 6,38.' : undefined);
    if (!invalid) save.mutate({ currency: code, source, markupPercent });
  }

  const status = rateStatus(code, base, rates, new Date());
  return (
    <li className="py-2.5">
      <form noValidate className="flex flex-wrap items-center gap-2" onSubmit={submit}>
        <span className="min-w-40 flex-1">
          <span className="block font-semibold">1 {code}</span>
          <span className="block text-xs text-text-muted">
            {names.of(code)}
            {status ? ` · ${status}` : ''}
          </span>
        </span>
        <Select
          label={`Origem da taxa de ${code}`}
          className="w-32!"
          value={source}
          options={sourceOptions(code, base)}
          onChange={setSource}
        />
        {manual ? (
          <Input
            aria-label={`Taxa de ${code} em ${base}`}
            inputMode="decimal"
            className="w-28! text-right"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        ) : (
          <span className="flex w-28 items-center gap-1">
            <Input
              aria-label={`Margem sobre a cotação de ${code}, em %`}
              inputMode="decimal"
              placeholder="0"
              className="text-right"
              value={margin}
              onChange={(event) => setMargin(event.target.value)}
            />
            <span className="text-text-muted">%</span>
          </span>
        )}
        <Button type="submit" disabled={save.isPending || !changed}>
          Salvar
        </Button>
      </form>
      <FormError message={problem ?? save.error?.message} />
    </li>
  );
}
