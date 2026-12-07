'use client';

import type { ProductDto } from '@ordely/contracts';
import { type CurrencyCode, isCurrencyCode } from '@ordely/domain';
import { useMutation } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/toast';
import { FormError } from '@/features/auth/auth-shell';
import { ProductPicker } from '@/features/orders/pickers';
import { purchasingApi } from './api';
import { PurchaseFields, type Rates, purchaseInput, usePurchaseValues } from './purchase-fields';
import { useRefreshPurchasing } from './refresh';

interface Props {
  /** Sem ciclo, a compra é avulsa: o que a pessoa já tinha. */
  cycleId: string | null;
  base: CurrencyCode;
  rates: Rates;
  listRate?: string | null;
  onClose: () => void;
  /** Já escolhido, quando se parte da ficha dele. */
  initialProduct?: ProductDto;
}

/** Compra de um produto escolhido na hora. */
export function ProductPurchaseSheet(props: Props) {
  const [product, setProduct] = useState<ProductDto | undefined>(props.initialProduct);
  return (
    <Sheet
      open
      title={props.cycleId ? 'Comprar outro produto' : 'Compra avulsa'}
      onClose={props.onClose}
    >
      <p className="mb-3 text-text-muted">
        {props.cycleId
          ? 'O produto entra na lista. Sem pedido esperando, vira sobra.'
          : 'Unidades que você já tinha. Ficam como sobra, para usar nos pedidos.'}
      </p>
      {product ? (
        <>
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="min-w-0 truncate font-semibold">{product.name}</span>
            <Button size="sm" onClick={() => setProduct(undefined)}>
              Trocar
            </Button>
          </div>
          <PurchaseForm key={product.id} product={product} {...props} />
        </>
      ) : (
        <ProductPicker currency={props.base} onPick={setProduct} />
      )}
    </Sheet>
  );
}

function PurchaseForm({
  product,
  cycleId,
  base,
  rates,
  listRate,
  onClose,
}: Props & { product: ProductDto }) {
  const notify = useToast();
  const refresh = useRefreshPurchasing();
  const estimate = product.estimatedCost;
  const [values, change] = usePurchaseValues(
    {
      quantity: 1,
      unitCostMinor: BigInt(estimate?.amountMinor ?? 0),
      currency: estimate && isCurrencyCode(estimate.currency) ? estimate.currency : base,
    },
    rates,
  );
  const [key] = useState(() => crypto.randomUUID());
  const [problem, setProblem] = useState<string>();
  const buy = useMutation({
    mutationFn: (input: Parameters<typeof purchasingApi.buy>[1]) =>
      purchasingApi.buy(cycleId, input, key),
    onSuccess: async () => {
      await refresh();
      notify('Compra registrada.');
      onClose();
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = purchaseInput(product.id, values, base);
    setProblem('problem' in result ? result.problem : undefined);
    if ('input' in result) buy.mutate(result.input);
  }

  return (
    <form noValidate className="flex flex-col gap-3" onSubmit={submit}>
      <PurchaseFields values={values} base={base} listRate={listRate} onChange={change} />
      <FormError message={problem ?? buy.error?.message} />
      <Button type="submit" variant="primary" disabled={buy.isPending}>
        {buy.isPending ? 'Registrando…' : 'Registrar compra'}
      </Button>
    </form>
  );
}
