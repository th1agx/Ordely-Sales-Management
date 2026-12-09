'use client';

import type { OrderDto, PaymentMethodDto, ProductDto } from '@ordely/contracts';
import { convert, convertBack, itemSubtotal, money, parseExchangeRate } from '@ordely/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { Initials } from '@/components/ui/initials';
import { PageHeader, Panel } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { DateField } from '@/components/ui/date-field';
import { Disclosure } from '@/components/ui/disclosure';
import { Field, Input, Textarea } from '@/components/ui/field';
import { MoneyInput } from '@/components/ui/money-input';
import { QuantityStepper } from '@/components/ui/quantity-stepper';
import { ChoiceGroup } from '@/components/ui/choice';
import { useToast } from '@/components/ui/toast';
import { LEFTOVERS_KEY, purchasingApi } from '@/features/purchasing/api';
import { useSession } from '@/features/session/session-gate';
import { ApiError } from '@/lib/api';
import { ORDERS_KEY, orderKey, ordersApi } from './api';
import {
  type DiscountValues,
  type FeeScope,
  withUnitFees,
  type DraftItem,
  NO_DISCOUNT,
  type OrderField,
  type OrderProblem,
  discountInput,
  draftItemsOf,
  itemInput,
  problemWith,
  totalsOf,
} from './form-values';
import { acceptedMethods, amountIn, asCurrency, withUsd } from './labels';
import {
  CustomerContact,
  CustomerPicker,
  CustomerSheet,
  ProductPicker,
  ProductSheet,
} from './pickers';
import { DollarRate, Usd, useUsd, useUsdRate } from './usd';

const errorMessage = (error: Error) =>
  error instanceof ApiError ? (error.fields[0]?.message ?? error.message) : error.message;

/** A previsão sugerida pela loja: hoje, no horário de Brasília, mais os dias dela. */
function suggestedDate(days: number | null): string {
  if (days === null) return '';
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(
    new Date(),
  );
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** O que um pedido novo já traz: de uma ficha de cliente ou produto, ou de outro pedido. */
export interface OrderStart {
  customer?: OrderDto['customer'];
  items?: DraftItem[];
  discountMinor?: string;
  feeMinor?: string;
  notes?: string;
}

/** Uma tela só para o pedido novo e para a edição. */
export function OrderForm({ order, start }: { order?: OrderDto; start?: OrderStart }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const notify = useToast();
  const ask = useConfirm();
  const { organization, can } = useSession();
  const currency = asCurrency(order?.currency ?? organization.baseCurrency);
  const amount = amountIn(currency);
  const usd = useUsd(currency);

  const [customer, setCustomer] = useState(order?.customer ?? start?.customer ?? null);
  const [items, setItems] = useState<DraftItem[]>(() =>
    order ? draftItemsOf(order) : (start?.items ?? []),
  );
  const [discount, setDiscount] = useState<DiscountValues>(() => ({
    ...NO_DISCOUNT,
    amountMinor: BigInt(order?.discountMinor ?? start?.discountMinor ?? 0),
  }));
  const [discountTouched, setDiscountTouched] = useState(false);
  // Recolhido, a não ser que o pedido já chegue com desconto.
  const [startsDiscounted] = useState(() => discount.amountMinor > 0n);
  const [feeScope, setFeeScope] = useState<FeeScope>(() =>
    items.some((item) => (item.unitFeeMinor ?? 0n) > 0n) ? 'item' : 'order',
  );
  const [itemFeeKind, setItemFeeKind] = useState<DiscountValues['kind']>('amount');
  const [fee, setFee] = useState<DiscountValues>(() => ({
    ...NO_DISCOUNT,
    // Com a taxa por produto, o total guardado é a soma delas e não vale como taxa do pedido.
    amountMinor: feeScope === 'item' ? 0n : BigInt(order?.feeMinor ?? start?.feeMinor ?? 0),
  }));
  const [feeTouched, setFeeTouched] = useState(false);
  const usdRate = useUsdRate();
  const [expectedDate, setExpectedDate] = useState(() =>
    order ? (order.expectedDate ?? '') : suggestedDate(organization.defaultLeadDays),
  );
  const [notes, setNotes] = useState(order?.notes ?? start?.notes ?? '');
  const [advance, setAdvance] = useState(0n);
  const methods = acceptedMethods(organization.paymentMethods);
  const [method, setMethod] = useState<PaymentMethodDto>(() => methods[0]!.value);
  const [problem, setProblem] = useState<OrderProblem | null>(null);
  const customerErrorId = useId();
  const itemsErrorId = useId();
  // A folha aberta pelo lápis: a ficha do cliente ou o cadastro de um produto do pedido.
  const [editing, setEditing] = useState<{ customer: string } | { product: string } | null>(null);
  const [dirty, setDirty] = useState(false);
  // Uma chave por pedido: um toque duplo ou uma rede instável não criam dois.
  const [key] = useState(() => crypto.randomUUID());

  // ⌘ ou Ctrl com Enter confirma sem sair do teclado: o atalho de quem registra vários pedidos.
  const submitRef = useRef<(draft: boolean) => void>(() => undefined);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        submitRef.current(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const change = <Value,>(set: (value: Value) => void) => {
    return (value: Value) => {
      set(value);
      setDirty(true);
      setProblem(null);
    };
  };
  const changeItems = change(setItems);
  const changeDiscount = (patch: Partial<DiscountValues>) => {
    setDiscountTouched(true);
    change(setDiscount)({ ...discount, ...patch });
  };
  const patchItem = (itemKey: string, patch: Partial<DraftItem>) =>
    changeItems(items.map((item) => (item.key === itemKey ? { ...item, ...patch } : item)));

  function addProduct(product: ProductDto) {
    setDirty(true);
    setProblem(null);
    const itemKey = crypto.randomUUID();
    const price = BigInt(product.suggestedPriceMinor ?? 0);
    const listPriceMinor = product.suggestedPriceMinor ? price : null;
    setItems((current) => {
      const existing = current.find((item) => item.productId === product.id);
      if (existing) {
        return current.map((item) =>
          item === existing ? { ...item, quantity: item.quantity + 1 } : item,
        );
      }
      const added = { productId: product.id, name: product.name, sku: product.sku };
      return [
        ...current,
        { ...added, key: itemKey, quantity: 1, unitPriceMinor: price, listPriceMinor, minimum: 1 },
      ];
    });
  }

  function removeItem(removed: DraftItem) {
    changeItems(items.filter((item) => item.key !== removed.key));
    notify(`${removed.name} removido do pedido.`, {
      label: 'Desfazer',
      run: () =>
        setItems((current) =>
          current.some((item) => item.productId === removed.productId)
            ? current
            : [...current, removed],
        ),
    });
  }

  // Quem cuida de compras vê, ao escolher o produto, o que já tem em sobra.
  const leftoverList = useQuery({
    queryKey: LEFTOVERS_KEY,
    queryFn: purchasingApi.leftovers,
    enabled: can('purchasing') && !order,
  });
  const leftovers = new Map(
    (leftoverList.data?.items ?? [])
      .filter((row) => row.available > 0)
      .map((row) => [row.productId, row.available]),
  );
  const inOrder = new Map(items.map((item) => [item.productId, item.quantity]));

  /** O cadastro mudou: o item leva o nome novo, e um item ainda sem preço recebe o sugerido. */
  function productSaved(product: ProductDto) {
    const listPriceMinor = product.suggestedPriceMinor ? BigInt(product.suggestedPriceMinor) : null;
    setItems((current) =>
      current.map((item) =>
        item.productId === product.id
          ? {
              ...item,
              name: product.name,
              sku: product.sku,
              listPriceMinor,
              ...(item.unitPriceMinor === 0n && listPriceMinor
                ? { unitPriceMinor: listPriceMinor }
                : {}),
            }
          : item,
      ),
    );
  }

  const feeItems = withUnitFees(items, feeScope, itemFeeKind);
  const orderFee = feeScope === 'order' ? fee : NO_DISCOUNT;
  const totals = feeItems ? totalsOf(feeItems, discount, orderFee) : null;
  const changeFee = (patch: Partial<DiscountValues>) => {
    setFeeTouched(true);
    change(setFee)({ ...fee, ...patch });
  };
  // Preço em dólar: converte pela cotação de agora e grava em reais.
  const dollarPrice = usdRate && currency !== 'USD' ? parseExchangeRate(usdRate) : null;

  const save = useMutation({
    mutationFn: (draft: boolean) => {
      const shared = {
        customerId: customer!.id,
        items: feeItems!.map(itemInput),
        expectedDate: expectedDate || null,
        notes,
      };
      if (order) {
        return ordersApi.update(
          order.id,
          {
            ...shared,
            ...(discountTouched ? { discount: discountInput(discount) } : {}),
            ...(feeTouched ? { fee: discountInput(orderFee) } : {}),
          },
          order.version,
        );
      }
      return ordersApi.create(
        {
          ...shared,
          discount: discountInput(discount),
          fee: discountInput(orderFee),
          draft,
          ...(advance > 0n ? { advance: { amountMinor: String(advance), method } } : {}),
        },
        key,
      );
    },
    onSuccess: async (saved) => {
      setDirty(false);
      queryClient.setQueryData(orderKey(saved.id), saved);
      await queryClient.invalidateQueries({ queryKey: ORDERS_KEY });
      notify(
        order
          ? 'Pedido atualizado.'
          : `${saved.lifecycle === 'draft' ? 'Rascunho' : 'Pedido'} #${saved.number} salvo.`,
      );
      router.replace(`/pedidos/${saved.number}`);
    },
  });

  function submit(draft: boolean) {
    const found: OrderProblem | null =
      problemWith({
        customerId: customer?.id,
        items: feeItems ?? items,
        discount,
        fee: orderFee,
        advanceMinor: order ? 0n : advance,
        draft: order ? order.lifecycle === 'draft' : draft,
      }) ??
      (feeItems ? null : { field: 'fee', message: 'Informe a taxa em percentual, entre 0 e 100.' });
    setProblem(found);
    if (!found) save.mutate(draft);
  }

  // O atalho sempre chama o envio da renderização mais recente, com os valores de agora.
  useEffect(() => {
    submitRef.current = (draft) => {
      if (!save.isPending) submit(draft);
    };
  });

  async function leave() {
    const sure =
      !dirty ||
      (await ask({
        title: 'Descartar as alterações deste pedido?',
        confirm: 'Descartar',
        keep: 'Continuar editando',
      }));
    if (sure) router.push(order ? `/pedidos/${order.number}` : '/pedidos');
  }

  const stale = save.error instanceof ApiError && save.error.code === 'ORDER_CHANGED';
  const message = problem?.message ?? (save.error ? errorMessage(save.error) : null);
  /** A mensagem também aparece junto do campo que precisa de correção. */
  const errorAt = (field: OrderField) => (problem?.field === field ? problem.message : undefined);

  return (
    <div className="mx-auto max-w-[680px] pb-44 md:pb-0 lg:max-w-[1060px]">
      <PageHeader
        title={order ? `Editar pedido #${order.number}` : 'Novo pedido'}
        back={{ label: order ? `o pedido #${order.number}` : 'Pedidos', onClick: leave }}
      />

      {/* No desktop, o preenchimento à esquerda e o resumo, parado, à direita. */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-8">
        <div className="flex min-w-0 flex-col gap-4">
          <Panel
            plain
            title="Cliente"
            className="rounded-lg border border-border bg-surface px-4 pb-2 pt-1"
          >
            {customer ? (
              <div className="flex min-h-12 items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-1">
                  <span className="mr-2 shrink-0">
                    <Initials name={customer.name} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[16px] font-medium">{customer.name}</span>
                    <CustomerContact id={customer.id} />
                  </span>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Editar ${customer.name}`}
                    onClick={() => setEditing({ customer: customer.id })}
                  >
                    <Pencil size={16} aria-hidden />
                  </Button>
                </span>
                <Button size="sm" onClick={() => change(setCustomer)(null)}>
                  Trocar
                </Button>
              </div>
            ) : (
              <CustomerPicker
                onPick={change(setCustomer)}
                errorId={errorAt('customer') ? customerErrorId : undefined}
              />
            )}
            <FieldProblem id={customerErrorId} message={errorAt('customer')} />
          </Panel>

          <Panel
            plain
            title="Produtos"
            className="rounded-lg border border-border bg-surface px-4 pb-2 pt-1"
          >
            {items.length > 0 ? (
              <ul className="mb-3 row-list">
                {items.map((item) => (
                  <li key={item.key} className="py-3 first:pt-0">
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <span className="flex min-w-0 items-start gap-1">
                        <span className="min-w-0">
                          <span className="block text-[15px] font-semibold leading-5">
                            {item.name}
                          </span>
                          <span className="text-xs text-text-muted">
                            <span className="font-mono">{item.sku}</span>
                            {item.listPriceMinor ? (
                              <>
                                {' · '}Preço de tabela{' '}
                                <span className="font-mono">{amount(item.listPriceMinor)}</span>
                              </>
                            ) : null}
                          </span>
                        </span>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="-mt-1.5 shrink-0"
                          aria-label={`Editar ${item.name}`}
                          onClick={() => setEditing({ product: item.productId })}
                        >
                          <Pencil size={16} aria-hidden />
                        </Button>
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        <span className="text-right font-mono text-[13px]">
                          {amount(itemSubtotal(item))}
                          <Usd minor={itemSubtotal(item)} currency={currency} />
                        </span>
                        <Button
                          size="icon"
                          variant="danger"
                          aria-label={`Remover ${item.name}`}
                          onClick={() => removeItem(item)}
                        >
                          <Trash2 size={16} aria-hidden />
                        </Button>
                      </span>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="flex flex-col gap-1.5">
                        <span aria-hidden className="text-[13px] font-medium">
                          Quantidade
                        </span>
                        <QuantityStepper
                          label={`Quantidade de ${item.name}`}
                          value={item.quantity}
                          min={item.minimum}
                          max={9999}
                          onChange={(quantity) => patchItem(item.key, { quantity })}
                        />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <span aria-hidden className="text-[13px] font-medium">
                          Preço neste pedido
                        </span>
                        <MoneyInput
                          label={`Preço de ${item.name}`}
                          currency={currency}
                          aria-invalid={problem?.itemKey === item.key}
                          aria-describedby={
                            problem?.itemKey === item.key ? `price-error-${item.key}` : undefined
                          }
                          value={item.unitPriceMinor}
                          onChange={(unitPriceMinor) =>
                            patchItem(item.key, { unitPriceMinor, usdMinor: undefined })
                          }
                        />
                        {dollarPrice ? (
                          <MoneyInput
                            label={`Preço em dólar de ${item.name}`}
                            currency="USD"
                            value={
                              item.usdMinor ??
                              convertBack(money(item.unitPriceMinor, currency), 'USD', dollarPrice)
                                .amountMinor
                            }
                            onChange={(usdMinor) =>
                              patchItem(item.key, {
                                usdMinor,
                                unitPriceMinor: convert(
                                  money(usdMinor, 'USD'),
                                  currency,
                                  dollarPrice,
                                ).amountMinor,
                              })
                            }
                          />
                        ) : null}
                      </div>
                    </div>
                    {leftovers.get(item.productId) ? (
                      <p className="mt-1.5 text-[13px] text-text-muted">
                        {leftovers.get(item.productId)} em sobra: dá para usar depois de salvar o
                        pedido.
                      </p>
                    ) : null}
                    {problem?.itemKey === item.key ? (
                      <FieldProblem id={`price-error-${item.key}`} message={problem.message} />
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
            <ProductPicker
              currency={currency}
              onPick={addProduct}
              inOrder={inOrder}
              leftovers={leftovers}
              errorId={errorAt('items') ? itemsErrorId : undefined}
            />
            <FieldProblem id={itemsErrorId} message={errorAt('items')} />
          </Panel>

          {editing && 'customer' in editing ? (
            <CustomerSheet
              id={editing.customer}
              onSaved={(saved) =>
                setCustomer({
                  id: saved.id,
                  name: saved.name,
                  phone: saved.phone,
                  whatsapp: saved.whatsapp,
                })
              }
              onClose={() => setEditing(null)}
            />
          ) : null}
          {editing && 'product' in editing ? (
            <ProductSheet
              id={editing.product}
              onSaved={productSaved}
              onClose={() => setEditing(null)}
            />
          ) : null}

          <Panel
            plain
            title="Detalhes"
            className="rounded-lg border border-border bg-surface px-4 pb-2 pt-1"
          >
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-3">
                <ChoiceGroup
                  label="Taxa cobrada"
                  value={feeScope}
                  options={[
                    { value: 'order', label: 'No pedido' },
                    { value: 'item', label: 'Por produto' },
                  ]}
                  onChange={(scope) => {
                    setFeeTouched(true);
                    change(setFeeScope)(scope);
                  }}
                />
                <ChoiceGroup
                  label="Taxa em"
                  value={feeScope === 'order' ? fee.kind : itemFeeKind}
                  options={[
                    { value: 'amount', label: currency },
                    { value: 'percent', label: '%' },
                  ]}
                  onChange={(kind) => {
                    if (feeScope === 'order') return changeFee({ kind });
                    setFeeTouched(true);
                    change(setItemFeeKind)(kind);
                  }}
                />
                {feeScope === 'order' ? (
                  <Field
                    label="Taxa"
                    hint="Somada ao total que o cliente paga."
                    error={errorAt('fee')}
                  >
                    {fee.kind === 'amount' ? (
                      <MoneyInput
                        label="Taxa"
                        currency={currency}
                        value={fee.amountMinor}
                        onChange={(amountMinor) => changeFee({ amountMinor })}
                      />
                    ) : (
                      <Input
                        inputMode="decimal"
                        value={fee.percent}
                        onChange={(event) => changeFee({ percent: event.target.value.trim() })}
                      />
                    )}
                  </Field>
                ) : items.length === 0 ? (
                  <p className="text-[13px] text-text-muted">
                    Adicione os produtos para informar a taxa de cada um.
                  </p>
                ) : (
                  <>
                    {items.map((item) =>
                      itemFeeKind === 'amount' ? (
                        <Field key={item.key} label={`Taxa por unidade de ${item.name}`}>
                          <MoneyInput
                            label={`Taxa por unidade de ${item.name}`}
                            currency={currency}
                            value={item.feeMinor ?? 0n}
                            onChange={(feeMinor) => {
                              setFeeTouched(true);
                              patchItem(item.key, { feeMinor });
                            }}
                          />
                        </Field>
                      ) : (
                        <Field key={item.key} label={`Taxa em % de ${item.name}`}>
                          <Input
                            inputMode="decimal"
                            value={item.feePercent ?? ''}
                            onChange={(event) => {
                              setFeeTouched(true);
                              patchItem(item.key, { feePercent: event.target.value.trim() });
                            }}
                          />
                        </Field>
                      ),
                    )}
                    <p className="text-[13px] text-text-muted">
                      Somada ao total que o cliente paga.
                    </p>
                    <FieldProblem id="item-fee-error" message={errorAt('fee')} />
                  </>
                )}
              </div>
              <Disclosure title="Desconto" open={startsDiscounted || Boolean(errorAt('discount'))}>
                <div className="flex flex-col gap-3 pb-1">
                  <ChoiceGroup
                    label="Desconto em"
                    value={discount.kind}
                    options={[
                      { value: 'amount', label: currency },
                      { value: 'percent', label: '%' },
                    ]}
                    onChange={(kind) => changeDiscount({ kind })}
                  />
                  <Field label="Desconto" error={errorAt('discount')}>
                    {discount.kind === 'amount' ? (
                      <MoneyInput
                        label="Desconto"
                        currency={currency}
                        value={discount.amountMinor}
                        onChange={(amountMinor) => changeDiscount({ amountMinor })}
                      />
                    ) : (
                      <Input
                        inputMode="decimal"
                        value={discount.percent}
                        onChange={(event) => changeDiscount({ percent: event.target.value.trim() })}
                      />
                    )}
                  </Field>
                </div>
              </Disclosure>
              <DateField
                clearable
                label="Previsão de atendimento"
                value={expectedDate}
                onChange={change(setExpectedDate)}
              />
              <Field label="Observações">
                <Textarea
                  maxLength={1000}
                  value={notes}
                  onChange={(event) => change(setNotes)(event.target.value)}
                />
              </Field>
            </div>
          </Panel>

          {order ? null : (
            <div className="border-t border-border-strong py-1">
              <Disclosure title="Registrar adiantamento">
                <div className="flex flex-col gap-3 pb-3">
                  <Field label="Valor recebido" error={errorAt('advance')}>
                    <MoneyInput
                      label="Adiantamento"
                      currency={currency}
                      value={advance}
                      onChange={change(setAdvance)}
                    />
                  </Field>
                  <ChoiceGroup
                    label="Forma"
                    value={method}
                    options={methods}
                    onChange={setMethod}
                  />
                </div>
              </Disclosure>
            </div>
          )}
        </div>

        <div className="order-form-footer fixed inset-x-0 bottom-0 z-10 border-t-2 border-text bg-surface px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] md:static md:mt-4 md:bg-transparent md:px-0 md:pb-0 lg:sticky lg:top-6 lg:mt-0 lg:flex lg:flex-col lg:rounded-lg lg:border lg:border-border lg:bg-surface lg:p-5">
          <p role="alert" className="mb-2 text-[13px] text-danger empty:hidden">
            {message}
          </p>
          {stale ? (
            <Button className="mb-2 w-full" onClick={() => window.location.reload()}>
              Recarregar o pedido
            </Button>
          ) : null}
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <span className="text-text-muted">
              Total
              <span className="lg:hidden">
                {totals && totals.discountMinor > 0n
                  ? ` (desconto de ${withUsd(amount(totals.discountMinor), usd(totals.discountMinor))})`
                  : ''}
                {totals && totals.feeMinor > 0n
                  ? ` (taxa de ${withUsd(amount(totals.feeMinor), usd(totals.feeMinor))})`
                  : ''}
              </span>
            </span>
            <span className="font-display text-[30px] font-semibold leading-9">
              {totals ? amount(totals.totalMinor) : '–'}
              {totals ? (
                <Usd
                  minor={totals.totalMinor}
                  currency={currency}
                  className="block text-right text-[14px] font-normal leading-5 text-text-muted"
                />
              ) : null}
            </span>
          </div>
          <DollarRate
            currency={currency}
            className="-mt-2 mb-3 text-right text-xs text-text-muted"
          />
          <div className="hidden lg:order-first lg:block">
            <h2 className="text-[14px] font-semibold">Resumo</h2>
            <p className="mt-0.5 truncate text-[13px] text-text-muted">
              {customer ? customer.name : 'Sem cliente ainda'}
            </p>
            <dl className="my-4 flex flex-col gap-2 border-y border-border py-3 text-[13px]">
              {(
                [
                  ['Unidades', String(items.reduce((sum, item) => sum + (item.quantity || 0), 0))],
                  ['Subtotal', totals ? amount(totals.subtotalMinor) : '–'],
                  totals && totals.discountMinor > 0n
                    ? ['Desconto', `− ${amount(totals.discountMinor)}`]
                    : null,
                  totals && totals.feeMinor > 0n ? ['Taxa', amount(totals.feeMinor)] : null,
                ] as const
              ).map((line) =>
                line ? (
                  <div key={line[0]} className="flex justify-between gap-3">
                    <dt className="text-text-muted">{line[0]}</dt>
                    <dd className="font-mono">{line[1]}</dd>
                  </div>
                ) : null,
              )}
            </dl>
          </div>
          <div className="flex gap-2 lg:flex-col-reverse">
            {order ? null : (
              <Button disabled={save.isPending} onClick={() => submit(true)}>
                Salvar rascunho
              </Button>
            )}
            <Button
              variant="primary"
              className="flex-1 lg:flex-none"
              disabled={save.isPending}
              onClick={() => submit(false)}
            >
              {save.isPending ? 'Salvando…' : order ? 'Salvar alterações' : 'Confirmar pedido'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** O erro junto do campo; o rodapé repete a mensagem, porque no celular o campo pode estar longe. */
function FieldProblem({ id, message }: { id?: string; message: string | undefined }) {
  return message ? (
    <p id={id} className="mt-1.5 text-[13px] text-danger">
      {message}
    </p>
  ) : null;
}
