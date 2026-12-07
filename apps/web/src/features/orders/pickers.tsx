'use client';

import type { CustomerDto, ProductDto } from '@ordely/contracts';
import { addressLines, hideDocument } from '@ordely/domain';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Combobox } from '@/components/ui/combobox';
import { ProductPhoto } from '@/components/ui/product-photo';
import { FormError } from '@/features/auth/auth-shell';
import { catalogApi } from '@/features/catalog/api';
import { ProductForm } from '@/features/catalog/product-form';
import { customersApi } from '@/features/customers/api';
import { CustomerForm } from '@/features/customers/customer-form';
import { useDebounced } from '@/features/list/use-filters';
import { useSession } from '@/features/session/session-gate';
import { formatPhone } from '@/lib/format';
import { amountIn, asCurrency, withUsd } from './labels';
import { useUsd } from './usd';

const OPTIONS = 6;
const DELAY_MS = 150;

function useSearchTerm() {
  const [query, setQuery] = useState('');
  const term = useDebounced(query.trim(), DELAY_MS);
  return { setQuery, term, typing: query.trim() !== term };
}

/** Busca o cliente no servidor; criar abre a folha de cadastro, já com o nome digitado. */
export function CustomerPicker({
  onPick,
  errorId,
}: {
  onPick: (customer: CustomerDto) => void;
  errorId?: string;
}) {
  const { setQuery, term, typing } = useSearchTerm();
  const [creating, setCreating] = useState<string | null>(null);
  const found = useQuery({
    queryKey: ['customers', 'pick', term],
    // Sem busca, quem comprou há pouco vem primeiro: o cliente de agora costuma ser o de ontem.
    queryFn: () =>
      customersApi.list({ status: 'active', search: term, limit: OPTIONS, sort: 'recent' }),
  });

  return (
    <>
      <Combobox
        label="Cliente"
        errorId={errorId}
        invalid={Boolean(errorId)}
        placeholder="Buscar ou criar cliente"
        searching={typing || found.isFetching}
        onSearch={setQuery}
        options={(found.data?.items ?? []).map((customer) => {
          const phone = customer.whatsapp ?? customer.phone;
          // WhatsApp e documento escondido separam dois clientes de mesmo nome sem expor o CPF.
          const detail = [
            phone ? formatPhone(phone) : null,
            customer.document ? hideDocument(customer.document) : null,
          ]
            .filter(Boolean)
            .join(' · ');
          return { id: customer.id, label: customer.name, ...(detail ? { detail } : {}) };
        })}
        onSelect={(id) => {
          const customer = found.data?.items.find((item) => item.id === id);
          if (customer) onPick(customer);
        }}
        onCreate={setCreating}
      />
      <FormError message={found.error?.message} />
      {creating === null ? null : (
        <CustomerForm
          customer={null}
          initialName={creating}
          onSaved={onPick}
          onClose={() => setCreating(null)}
        />
      )}
    </>
  );
}

/** Busca o produto ativo por nome ou SKU; criar abre a folha de cadastro, já com o nome. */
export function ProductPicker({
  currency,
  onPick,
  inOrder,
  leftovers,
  errorId,
}: {
  currency: string;
  onPick: (product: ProductDto) => void;
  /** Quantas unidades de cada produto já estão no pedido. */
  inOrder?: ReadonlyMap<string, number>;
  /** Sobras por produto; só quem cuida de compras as vê. */
  leftovers?: ReadonlyMap<string, number>;
  errorId?: string;
}) {
  const { organization } = useSession();
  const { setQuery, term, typing } = useSearchTerm();
  const [creating, setCreating] = useState<string | null>(null);
  const found = useQuery({
    queryKey: ['products', 'pick', term],
    queryFn: () => catalogApi.products({ status: 'active', search: term, limit: OPTIONS }),
  });
  const amount = amountIn(currency);
  const usd = useUsd(currency);

  return (
    <>
      <Combobox
        label="Adicionar produto"
        errorId={errorId}
        invalid={Boolean(errorId)}
        placeholder="Adicionar produto"
        searching={typing || found.isFetching}
        onSearch={setQuery}
        // A lista continua aberta: quatro produtos não são quatro vezes abrir, buscar e escolher.
        keepOpen
        options={(found.data?.items ?? []).map((product) => {
          const added = inOrder?.get(product.id);
          const spare = leftovers?.get(product.id);
          return {
            id: product.id,
            label: product.name,
            lead: (
              <ProductPhoto
                size="sm"
                product={{
                  productId: product.id,
                  name: product.name,
                  photoVersion: product.photoVersion,
                }}
              />
            ),
            detail: [
              added ? `${added} no pedido` : null,
              spare ? `${spare} em sobra` : null,
              product.suggestedPriceMinor
                ? withUsd(amount(product.suggestedPriceMinor), usd(product.suggestedPriceMinor))
                : 'sem preço',
              product.sku,
            ]
              .filter(Boolean)
              .join(' · '),
          };
        })}
        onSelect={(id) => {
          const product = found.data?.items.find((item) => item.id === id);
          if (product) onPick(product);
        }}
        onCreate={setCreating}
      />
      <FormError message={found.error?.message} />
      {creating === null ? null : (
        <ProductForm
          product={null}
          initialName={creating}
          baseCurrency={asCurrency(organization.baseCurrency)}
          onSaved={onPick}
          // Um parecido que já existe entra no pedido no lugar do cadastro novo.
          onOpen={(existing) => {
            onPick(existing);
            setCreating(null);
          }}
          onClose={() => setCreating(null)}
        />
      )}
    </>
  );
}

/**
 * O WhatsApp (ou o telefone) e o documento escondido do cliente escolhido, para conferir que é
 * a pessoa certa. A ficha vem do cache quando o cliente acabou de ser escolhido ou editado.
 */
export function CustomerContact({ id }: { id: string }) {
  const customer = useQuery({
    queryKey: ['customers', 'one', id],
    queryFn: () => customersApi.get(id),
  });
  const data = customer.data;
  if (!data) return null;
  const phone = data.whatsapp ?? data.phone;
  const text = [
    phone ? formatPhone(phone) : 'Sem WhatsApp',
    data.document ? hideDocument(data.document) : 'Sem documento',
  ].join(' · ');
  const address = addressLines({ ...data, number: data.streetNumber });
  return (
    <span className="block text-[13px] text-text-muted">
      <span className="block truncate">{text}</span>
      {address.length > 0 ? <span className="block">{address.join(', ')}</span> : null}
    </span>
  );
}

/** Abre a ficha do cliente do pedido para corrigir os dados sem sair da tela. */
export function CustomerSheet({
  id,
  onSaved,
  onClose,
}: {
  id: string;
  onSaved: (customer: CustomerDto) => void;
  onClose: () => void;
}) {
  const customer = useQuery({
    queryKey: ['customers', 'one', id],
    queryFn: () => customersApi.get(id),
  });
  if (!customer.data) return null;
  return <CustomerForm customer={customer.data} onSaved={onSaved} onClose={onClose} />;
}

/** Abre o cadastro do produto de um item; o preço do pedido não muda com ele. */
export function ProductSheet({
  id,
  onSaved,
  onClose,
}: {
  id: string;
  onSaved: (product: ProductDto) => void;
  onClose: () => void;
}) {
  const { organization } = useSession();
  const [current, setCurrent] = useState(id);
  const product = useQuery({
    queryKey: ['products', 'one', current],
    queryFn: () => catalogApi.product(current),
  });
  if (!product.data) return null;
  return (
    <ProductForm
      key={current}
      product={product.data}
      baseCurrency={asCurrency(organization.baseCurrency)}
      onSaved={onSaved}
      onOpen={(other) => setCurrent(other.id)}
      onClose={onClose}
    />
  );
}
