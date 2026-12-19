'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { CustomerDto, CustomerInput } from '@ordely/contracts';
import {
  isCompletePostalCode,
  maskDocument,
  maskPhone,
  maskPostalCode,
  normalizePhone,
} from '@ordely/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { type Path, useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { useSession } from '@/features/session/session-gate';
import { ApiError } from '@/lib/api';
import { customersApi } from './api';
import {
  type CustomerFormValues,
  customerFormSchema,
  customerFormValues,
  lookUpPostalCode,
} from './customer-values';

const FORM_ID = 'customer-form';
const MINIMUM_PHONE_DIGITS = 8;
const ADDRESS_PARTS = [
  'postalCode',
  'street',
  'streetNumber',
  'complement',
  'district',
  'city',
  'state',
] as const;

/** Folha de cadastro e edição; sem `customer`, cria um novo. */
export function CustomerForm({
  customer,
  initialName,
  onClose,
  onSaved,
}: {
  customer: CustomerDto | null;
  /** O que foi digitado na busca, para o cadastro começar com o nome. */
  initialName?: string | undefined;
  onClose: () => void;
  /** Quem abriu a folha recebe o cliente salvo: um pedido passa a usá-lo. */
  onSaved?: ((customer: CustomerDto) => void) | undefined;
}) {
  const queryClient = useQueryClient();
  const notify = useToast();
  const form = useForm<CustomerFormValues, unknown, CustomerInput>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: customerFormValues(customer, initialName),
  });
  const { errors, isDirty } = form.formState;

  const done = async (message: string) => {
    await queryClient.invalidateQueries({ queryKey: ['customers'] });
    notify(message);
    onClose();
  };
  const save = useMutation({
    mutationFn: (input: CustomerInput) =>
      customer ? customersApi.update(customer.id, input) : customersApi.create(input),
    onSuccess: async (saved) => {
      onSaved?.(saved);
      await done(customer ? 'Cliente atualizado.' : 'Cliente cadastrado.');
    },
    onError: (error) => {
      // O documento repetido aparece junto do campo, que é onde se corrige.
      if (error instanceof ApiError && error.code === 'CUSTOMER_DOCUMENT_TAKEN') {
        form.setError('document', { message: error.message });
      }
    },
  });
  // Um cadastro antigo tem só a linha do endereço: sem partes preenchidas, ela continua.
  const legacyAddress = customer?.address && !customer.street ? customer.address : null;
  function submit(values: CustomerInput) {
    const noParts = ADDRESS_PARTS.every((part) => !values[part]);
    if (noParts && legacyAddress) {
      for (const part of ADDRESS_PARTS) delete values[part];
    }
    save.mutate(values);
  }

  /** Aplica a máscara a cada tecla; o campo continua sendo do formulário. */
  const masked = (name: Path<CustomerFormValues>, mask: (value: string) => string) =>
    form.register(name, {
      onChange: (event: { target: { value: string } }) => {
        const value = mask(event.target.value);
        if (value !== event.target.value) form.setValue(name, value, { shouldDirty: true });
      },
    });

  // O CEP completo preenche logradouro, bairro, cidade e UF; o número fica com a pessoa.
  const [postal, setPostal] = useState<'idle' | 'searching' | 'missing' | 'failed'>('idle');
  const lookup = useRef<AbortController | null>(null);
  // O último CEP que já preencheu o endereço: sair do campo não busca de novo.
  const filledFrom = useRef('');
  async function findAddress(value: string) {
    const digits = value.replace(/\D/g, '');
    if (!isCompletePostalCode(digits)) {
      lookup.current?.abort();
      return setPostal('idle');
    }
    if (digits === filledFrom.current) return;
    lookup.current?.abort();
    const controller = new AbortController();
    lookup.current = controller;
    setPostal('searching');
    const found = await lookUpPostalCode(digits, controller.signal).then(
      (address) => address ?? ('missing' as const),
      () => 'failed' as const,
    );
    if (controller.signal.aborted) return;
    if (typeof found === 'string') return setPostal(found);
    filledFrom.current = digits;
    setPostal('idle');
    for (const [part, text] of Object.entries(found)) {
      if (text) form.setValue(part as Path<CustomerFormValues>, text, { shouldDirty: true });
    }
  }
  // Aviso, não bloqueio: familiares podem compartilhar um número (PRODUCT §6.2).
  const [phone, setPhone] = useState('');
  const normalized = normalizePhone(phone) ?? '';
  const sameNumber = useQuery({
    queryKey: ['customers', 'phone', normalized],
    queryFn: () => customersApi.withPhone(normalized),
    enabled: normalized.length >= MINIMUM_PHONE_DIGITS,
  });
  const others = sameNumber.data?.items.filter((item) => item.id !== customer?.id) ?? [];

  const ask = useConfirm();
  // Cadastro com os dados apagados (LGPD) não volta a receber dados.
  const editable = useSession().can('sales.write') && !customer?.anonymized;
  const phoneField = (name: 'phone' | 'whatsapp', label: string) => {
    const field = masked(name, maskPhone);
    return (
      <Field label={label} hint="Com DDD." error={errors[name]?.message}>
        <Input
          type="tel"
          inputMode="tel"
          autoComplete="off"
          {...field}
          onBlur={(event) => {
            setPhone(event.target.value);
            return field.onBlur(event);
          }}
        />
      </Field>
    );
  };
  const postalField = masked('postalCode', maskPostalCode);

  async function leave() {
    const sure =
      !isDirty ||
      (await ask({
        title: 'Descartar as alterações?',
        confirm: 'Descartar',
        keep: 'Continuar editando',
      }));
    if (sure) onClose();
  }

  return (
    <Sheet
      open
      title={!customer ? 'Novo cliente' : editable ? 'Editar cliente' : 'Cliente'}
      onClose={leave}
      footer={
        !editable ? null : (
          <Button type="submit" form={FORM_ID} variant="primary" disabled={save.isPending}>
            {save.isPending ? 'Salvando…' : 'Salvar cliente'}
          </Button>
        )
      }
    >
      <form
        id={FORM_ID}
        noValidate
        className="flex flex-col gap-3"
        onSubmit={form.handleSubmit(submit)}
      >
        {/* Quem só consulta vê os mesmos campos, sem poder mudá-los. */}
        <fieldset disabled={!editable} className="contents">
          <Field label="Nome" required={editable} error={errors.name?.message}>
            <Input
              autoComplete="off"
              aria-invalid={Boolean(errors.name)}
              {...form.register('name')}
            />
          </Field>
          <Field
            label="CPF ou CNPJ"
            required={editable}
            hint="Os dígitos são conferidos ao salvar."
            error={errors.document?.message}
          >
            <Input
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              {...masked('document', maskDocument)}
            />
          </Field>
          {phoneField('whatsapp', 'WhatsApp')}
          {phoneField('phone', 'Telefone')}
          <p role="status" className="text-[13px] text-warning empty:hidden">
            {others.length > 0
              ? `Este número já está em: ${others.map((item) => item.name).join(', ')}. Dá para salvar mesmo assim.`
              : null}
          </p>
          <Field label="E-mail" error={errors.email?.message}>
            <Input type="email" autoComplete="off" {...form.register('email')} />
          </Field>
          <fieldset className="mt-2 flex flex-col gap-3 border-t border-border pt-3">
            <legend className="float-left mb-1 text-[15px] font-semibold">Endereço</legend>
            {legacyAddress ? (
              <p className="clear-both text-[13px] text-text-muted">
                Endereço anterior: {legacyAddress}. Preencha as partes para substituí-lo.
              </p>
            ) : null}
            <div className="clear-both w-40">
              <Field label="CEP" error={errors.postalCode?.message}>
                <Input
                  inputMode="numeric"
                  autoComplete="off"
                  {...postalField}
                  onChange={(event) => {
                    void postalField.onChange(event);
                    void findAddress(event.target.value);
                  }}
                  // Colado ou preenchido pelo navegador, o CEP ainda é buscado ao sair do campo.
                  onBlur={(event) => {
                    void postalField.onBlur(event);
                    void findAddress(event.target.value);
                  }}
                />
              </Field>
            </div>
            <p role="status" className="-mt-1.5 text-[13px] text-text-muted empty:hidden">
              {postal === 'searching'
                ? 'Buscando o endereço…'
                : postal === 'missing'
                  ? 'CEP não encontrado. Preencha o endereço.'
                  : postal === 'failed'
                    ? 'Não deu para buscar o endereço agora. Preencha à mão ou recarregue a página.'
                    : null}
            </p>
            <Field label="Logradouro" error={errors.street?.message}>
              <Input autoComplete="off" {...form.register('street')} />
            </Field>
            <div className="flex gap-2">
              <div className="w-28 shrink-0">
                <Field label="Número" error={errors.streetNumber?.message}>
                  <Input autoComplete="off" {...form.register('streetNumber')} />
                </Field>
              </div>
              <div className="min-w-0 flex-1">
                <Field label="Complemento" error={errors.complement?.message}>
                  <Input autoComplete="off" {...form.register('complement')} />
                </Field>
              </div>
            </div>
            <Field label="Bairro" error={errors.district?.message}>
              <Input autoComplete="off" {...form.register('district')} />
            </Field>
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <Field label="Cidade" error={errors.city?.message}>
                  <Input autoComplete="off" {...form.register('city')} />
                </Field>
              </div>
              <div className="w-20 shrink-0">
                <Field label="UF" error={errors.state?.message}>
                  <Input
                    autoComplete="off"
                    autoCapitalize="characters"
                    maxLength={2}
                    {...masked('state', (value) => value.replace(/[^a-z]/gi, '').toUpperCase())}
                  />
                </Field>
              </div>
            </div>
          </fieldset>
          <Field label="Observações" error={errors.notes?.message}>
            <Textarea {...form.register('notes')} />
          </Field>
        </fieldset>
        <FormError
          message={
            save.error instanceof ApiError && save.error.code === 'CUSTOMER_DOCUMENT_TAKEN'
              ? undefined
              : save.error?.message
          }
        />
      </form>
    </Sheet>
  );
}
