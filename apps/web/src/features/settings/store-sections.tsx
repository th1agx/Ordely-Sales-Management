'use client';

import { maskPhone } from '@ordely/domain';
import {
  LOGO_MAX_BYTES,
  type OrganizationDto,
  type OrganizationUpdate,
  type PaymentMethodDto,
  organizationUpdateSchema,
} from '@ordely/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, type ReactNode, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/checkbox';
import { useConfirm } from '@/components/ui/confirm';
import { Field, Input, Textarea } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { paymentMethodLabels } from '@/features/orders/labels';
import { useSession } from '@/features/session/session-gate';
import { StoreLogo } from '@/features/session/store-logo';
import { ME_KEY } from '@/features/session/use-me';
import { shrinkImage } from '@/lib/image';
import { settingsApi } from './api';
import { SaveRow, Section } from './section';

function useRefreshStore() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['organization'] }),
      queryClient.invalidateQueries({ queryKey: ME_KEY }),
    ]);
}

/** Um bloco de dados da loja com o próprio botão de salvar. */
function StoreForm({
  title,
  description,
  changes,
  dirty,
  children,
}: {
  title: string;
  description: string;
  changes: () => OrganizationUpdate;
  dirty: boolean;
  children: ReactNode;
}) {
  const notify = useToast();
  const refresh = useRefreshStore();
  const [problem, setProblem] = useState<string>();
  const save = useMutation({
    mutationFn: settingsApi.updateOrganization,
    onSuccess: async () => {
      await refresh();
      notify(`${title}: alterações salvas.`);
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    const input = changes();
    const checked = organizationUpdateSchema.safeParse(input);
    setProblem(checked.success ? undefined : checked.error.issues[0]?.message);
    if (checked.success) save.mutate(input);
  }
  return (
    <Section title={title} description={description}>
      <form noValidate className="flex flex-col gap-4 pt-1 pb-4" onSubmit={submit}>
        {children}
        <FormError message={problem ?? save.error?.message} />
        <SaveRow
          label={`Salvar ${title.toLowerCase()}`}
          dirty={dirty}
          pending={save.isPending}
          saved={save.isSuccess}
        />
      </form>
    </Section>
  );
}

/** Muda o que está na tela e diz se difere do que está salvo. */
function useDraft<Draft extends Record<string, unknown>>(saved: Draft) {
  const [draft, setDraft] = useState(saved);
  return {
    draft,
    set: (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch })),
    dirty: JSON.stringify(draft) !== JSON.stringify(saved),
  };
}

export function StoreSections() {
  const { organization } = useSession();
  return (
    <>
      <Contact store={organization} />
      <Selling store={organization} />
      <Messages store={organization} />
    </>
  );
}

function Contact({ store }: { store: OrganizationDto }) {
  const { draft, set, dirty } = useDraft({
    contactPhone: store.contactPhone ?? '',
    contactEmail: store.contactEmail ?? '',
    address: store.address ?? '',
  });
  return (
    <StoreForm
      title="Contato"
      description="Como o cliente encontra a loja."
      dirty={dirty}
      changes={() => draft}
    >
      <Field label="Telefone da loja">
        <Input
          type="tel"
          inputMode="tel"
          maxLength={30}
          value={draft.contactPhone}
          onChange={(event) => set({ contactPhone: maskPhone(event.target.value) })}
        />
      </Field>
      <Field label="E-mail da loja">
        <Input
          type="email"
          maxLength={254}
          spellCheck={false}
          value={draft.contactEmail}
          onChange={(event) => set({ contactEmail: event.target.value.trim() })}
        />
      </Field>
      <Field label="Endereço" hint="Telefone e endereço saem na lista de compras impressa.">
        <Input
          maxLength={200}
          value={draft.address}
          onChange={(event) => set({ address: event.target.value })}
        />
      </Field>
    </StoreForm>
  );
}

function Selling({ store }: { store: OrganizationDto }) {
  const { draft, set, dirty } = useDraft({
    paymentMethods: [...store.paymentMethods].sort(),
    leadDays: store.defaultLeadDays === null ? '' : String(store.defaultLeadDays),
  });
  const toggle = (method: PaymentMethodDto) =>
    set({
      paymentMethods: (draft.paymentMethods.includes(method)
        ? draft.paymentMethods.filter((item) => item !== method)
        : [...draft.paymentMethods, method]
      ).sort(),
    });
  return (
    <StoreForm
      title="Vendas"
      description="O que o pedido novo já traz preenchido."
      dirty={dirty}
      changes={() => ({
        paymentMethods: draft.paymentMethods,
        defaultLeadDays: draft.leadDays === '' ? null : Number(draft.leadDays),
      })}
    >
      <fieldset>
        <legend className="mb-1 text-[13px] font-medium">Formas de pagamento aceitas</legend>
        {(Object.entries(paymentMethodLabels) as [PaymentMethodDto, string][]).map(
          ([method, label]) => (
            <CheckRow
              key={method}
              checked={draft.paymentMethods.includes(method)}
              onChange={() => toggle(method)}
            >
              {label}
            </CheckRow>
          ),
        )}
      </fieldset>
      <Field
        label="Prazo de entrega sugerido, em dias"
        hint="Preenche a previsão de um pedido novo. Em branco, não preenche."
      >
        <Input
          inputMode="numeric"
          className="max-w-32"
          value={draft.leadDays}
          onChange={(event) => set({ leadDays: event.target.value.replace(/\D/g, '').slice(0, 3) })}
        />
      </Field>
    </StoreForm>
  );
}

function Messages({ store }: { store: OrganizationDto }) {
  const { draft, set, dirty } = useDraft({
    messageGreeting: store.messageGreeting ?? '',
    messageFooter: store.messageFooter ?? '',
  });
  const greeting = (draft.messageGreeting.trim() || 'Olá, {nome}.').replaceAll('{nome}', 'Maria');
  return (
    <StoreForm
      title="Mensagens"
      description="O texto da proposta, do saldo e do recibo."
      dirty={dirty}
      changes={() => draft}
    >
      <Field label="Saudação" hint="Use {nome} onde entra o primeiro nome do cliente.">
        <Input
          maxLength={200}
          placeholder="Olá, {nome}."
          value={draft.messageGreeting}
          onChange={(event) => set({ messageGreeting: event.target.value })}
        />
      </Field>
      <Field
        label="Rodapé"
        hint="Aparece no fim da proposta, do saldo e do recibo. Ex.: chave Pix."
      >
        <Textarea
          maxLength={500}
          value={draft.messageFooter}
          onChange={(event) => set({ messageFooter: event.target.value })}
        />
      </Field>
      <figure className="border-l border-border-strong pl-3">
        <figcaption className="text-xs text-text-muted">Como o cliente recebe</figcaption>
        <p className="whitespace-pre-wrap text-[13px]">
          {`${greeting} Pedido #1 na ${store.name}:\n…${
            draft.messageFooter.trim() ? `\n\n${draft.messageFooter.trim()}` : ''
          }`}
        </p>
      </figure>
    </StoreForm>
  );
}

const LOGO_SIDE = 512;

export function LogoSection() {
  const { organization } = useSession();
  const notify = useToast();
  const ask = useConfirm();
  const refresh = useRefreshStore();
  const input = useRef<HTMLInputElement>(null);
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const image = await shrinkImage(file, LOGO_SIDE, LOGO_MAX_BYTES);
      await settingsApi.saveLogo(image);
    },
    onSuccess: async () => {
      await refresh();
      notify('Logo atualizada.');
    },
  });
  const remove = useMutation({
    mutationFn: settingsApi.removeLogo,
    onSuccess: async () => {
      await refresh();
      notify('Logo removida.');
    },
  });

  return (
    <Section title="Logo da loja" description="Aparece no menu e na lista impressa.">
      <div className="flex items-center gap-4 pt-1 pb-4">
        <StoreLogo
          organization={organization}
          className="h-20 w-20 border border-border"
          fallback={
            <span className="flex h-20 w-20 items-center justify-center rounded-sm border border-dashed border-border-strong text-xs text-text-muted">
              Sem logo
            </span>
          }
        />
        <div className="flex min-w-0 flex-col items-start gap-2">
          <p className="text-xs text-text-muted">PNG, JPEG ou WebP.</p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={upload.isPending} onClick={() => input.current?.click()}>
              {upload.isPending ? 'Enviando…' : 'Escolher imagem'}
            </Button>
            {organization.logoVersion ? (
              <Button
                variant="danger"
                disabled={remove.isPending}
                onClick={async () => {
                  const sure = await ask({ title: 'Remover a logo?', confirm: 'Remover logo' });
                  if (sure) remove.mutate();
                }}
              >
                Remover
              </Button>
            ) : null}
          </div>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label="Arquivo da logo"
            tabIndex={-1}
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              // Permite escolher o mesmo arquivo de novo depois de um erro.
              event.target.value = '';
              if (file) upload.mutate(file);
            }}
          />
          <FormError message={upload.error?.message ?? remove.error?.message} />
        </div>
      </div>
    </Section>
  );
}
