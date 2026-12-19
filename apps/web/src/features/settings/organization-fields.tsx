import { type OrganizationInput, currencySchema } from '@ordely/contracts';
import { Controller, type UseFormReturn } from 'react-hook-form';
import { Field, Input } from '@/components/ui/field';
import { Select } from '@/components/ui/select';

const currencyNames = new Intl.DisplayNames('pt-BR', { type: 'currency' });

export function OrganizationFields({ form }: { form: UseFormReturn<OrganizationInput> }) {
  const { errors } = form.formState;
  return (
    <>
      <Field label="Nome do negócio" required error={errors.name?.message}>
        <Input
          autoComplete="organization"
          aria-invalid={Boolean(errors.name)}
          {...form.register('name')}
        />
      </Field>
      <div className="flex flex-col gap-1.5">
        <Controller
          control={form.control}
          name="baseCurrency"
          render={({ field }) => (
            <Select
              showLabel
              label="Moeda em que você vende"
              required
              value={field.value ?? 'BRL'}
              options={currencySchema.options.map((code) => ({
                value: code,
                label: `${code} · ${currencyNames.of(code)}`,
              }))}
              onChange={field.onChange}
            />
          )}
        />
        <span className="text-xs text-text-muted">Pedidos e resultados são nesta moeda.</span>
      </div>
    </>
  );
}
