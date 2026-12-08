'use client';

import { type CreatedApiKeyDto, apiKeyInputSchema } from '@ordely/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Disclosure } from '@/components/ui/disclosure';
import { Field, Input } from '@/components/ui/field';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { settingsApi } from './api';
import { QueryState, Section } from './section';

const KEYS = ['api-keys'];

const messageOf = (error: Error) =>
  error instanceof ApiError ? (error.fields[0]?.message ?? error.message) : error.message;

/** As chaves com que o site da loja envia pedidos, e como usá-las. */
export function IntegrationsSection() {
  const notify = useToast();
  const ask = useConfirm();
  const queryClient = useQueryClient();
  const keys = useQuery({ queryKey: KEYS, queryFn: settingsApi.apiKeys });
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CreatedApiKeyDto>();
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEYS });
  const revoke = useMutation({
    mutationFn: settingsApi.revokeApiKey,
    onSuccess: async () => {
      await refresh();
      notify('Chave revogada.');
    },
    onError: (error) => notify(error.message, 'error'),
  });

  return (
    <Section
      title="Pedidos do site"
      description="Chaves para o site da loja enviar pedidos."
      {...(keys.data ? { count: keys.data.length } : {})}
    >
      <p className="pb-3 text-[13px] text-text-muted">
        Receba na Ordely os pedidos feitos no site da sua loja. Eles chegam como rascunho, para você
        conferir e confirmar. No site, use como SKU de cada produto o código que a Ordely mostra
        nele, como P13.
      </p>
      {keys.data ? (
        <>
          {keys.data.length > 0 ? (
            <ul className="divide-y divide-border border-y border-border">
              {keys.data.map((key) => (
                <li key={key.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{key.name}</span>
                    <span className="block truncate text-xs text-text-muted">
                      <span className="font-mono">{key.prefix}…</span>
                      {key.lastUsedAt
                        ? ` · usada em ${formatDate(new Date(key.lastUsedAt), new Date())}`
                        : ' · ainda não usada'}
                    </span>
                  </span>
                  <Button
                    size="sm"
                    variant="danger"
                    aria-label={`Revogar a chave ${key.name}`}
                    disabled={revoke.isPending}
                    onClick={async () => {
                      const sure = await ask({
                        title: `Revogar a chave ${key.name}?`,
                        text: 'O site que usa esta chave deixa de enviar pedidos na hora. Não dá para desfazer.',
                        confirm: 'Revogar chave',
                      });
                      if (sure) revoke.mutate(key.id);
                    }}
                  >
                    Revogar
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pb-2 text-text-muted">Nenhuma chave ainda.</p>
          )}
          <div className="py-3">
            <Button onClick={() => setCreating(true)}>Criar chave</Button>
          </div>
          <Usage />
        </>
      ) : (
        <QueryState error={keys.error} onRetry={() => keys.refetch()} />
      )}
      {creating ? (
        <NewKey
          onClose={() => setCreating(false)}
          onCreated={async (key) => {
            setCreating(false);
            setCreated(key);
            await refresh();
          }}
        />
      ) : null}
      {created ? <ShowKey created={created} onClose={() => setCreated(undefined)} /> : null}
    </Section>
  );
}

function NewKey({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (key: CreatedApiKeyDto) => void;
}) {
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string>();
  const create = useMutation({ mutationFn: settingsApi.createApiKey, onSuccess: onCreated });
  function submit(event: FormEvent) {
    event.preventDefault();
    const checked = apiKeyInputSchema.safeParse({ name });
    setProblem(checked.success ? undefined : checked.error.issues[0]?.message);
    if (checked.success) create.mutate(checked.data);
  }
  return (
    <Sheet
      open
      title="Criar chave"
      onClose={onClose}
      footer={
        <Button type="submit" form="new-api-key" variant="primary" disabled={create.isPending}>
          {create.isPending ? 'Criando…' : 'Criar chave'}
        </Button>
      }
    >
      <form id="new-api-key" noValidate className="flex flex-col gap-4" onSubmit={submit}>
        <Field label="Nome" hint="Para reconhecer de onde ela vem, como “Loja virtual”.">
          <Input
            maxLength={60}
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <FormError message={problem ?? (create.error ? messageOf(create.error) : undefined)} />
      </form>
    </Sheet>
  );
}

function ShowKey({ created, onClose }: { created: CreatedApiKeyDto; onClose: () => void }) {
  const notify = useToast();
  async function copy() {
    try {
      await navigator.clipboard.writeText(created.key);
      notify('Chave copiada.');
    } catch {
      notify('Não foi possível copiar. Selecione e copie a chave.', 'error');
    }
  }
  return (
    <Sheet
      open
      title="Guarde a chave agora"
      description={created.name}
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose}>
          Já guardei
        </Button>
      }
    >
      <p className="mb-3 text-text-muted">
        Esta é a única vez que a chave aparece. Quem tem a chave envia pedidos para a sua loja:
        guarde-a como uma senha. Se perder, revogue e crie outra.
      </p>
      <Field label="Chave">
        <Input
          readOnly
          spellCheck={false}
          className="font-mono text-[13px]"
          value={created.key}
          onFocus={(event) => event.target.select()}
        />
      </Field>
      <Button className="mt-3" onClick={copy}>
        Copiar chave
      </Button>
    </Sheet>
  );
}

/** Como o site chama a Ordely: o endereço, um exemplo e a documentação completa. */
function Usage() {
  // O endereço só existe no navegador: no servidor, a seção ainda está recolhida.
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => '',
  );
  const example = `curl -X POST ${origin}/api/v1/integrations/orders \\
  -H "Authorization: Bearer SUA_CHAVE" \\
  -H "Content-Type: application/json" \\
  -d '{
    "reference": "1001",
    "source": "site",
    "customer": { "name": "Maria Souza", "phone": "11999998888" },
    "items": [{ "sku": "P13", "quantity": 2, "unitPriceMinor": "24900" }]
  }'`;
  return (
    <Disclosure title="Como o site envia um pedido">
      <div className="space-y-2 pb-3 text-[13px]">
        <p>
          Uma requisição <span className="font-mono">POST</span> por pedido, com a chave no
          cabeçalho <span className="font-mono">Authorization</span>. Os valores vão em centavos.
          Enviar de novo o mesmo <span className="font-mono">reference</span> não cria outro pedido.
        </p>
        <pre className="overflow-x-auto rounded-sm bg-surface-subtle p-3 font-mono text-xs leading-5">
          {example}
        </pre>
        <p>
          <a
            href="/api/v1/integrations/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-accent-text underline"
          >
            Documentação completa (OpenAPI)
          </a>
        </p>
      </div>
    </Disclosure>
  );
}
