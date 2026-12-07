import type { OrderDto } from '@ordely/contracts';
import { paymentMethodLabels, withUsd } from './labels';
import { useUsd } from './usd';

const SOURCES: Record<string, string> = {
  shopify: 'Shopify',
  woocommerce: 'WooCommerce',
  nuvemshop: 'Nuvemshop',
  site: 'o site',
  api: 'o site',
};

/** O nome de onde o pedido veio, como o vendedor o conhece. */
export const sourceLabel = (source: string) => SOURCES[source] ?? source;

/**
 * O que o site mandou e a Ordely não pôde aplicar sozinha: itens sem SKU conhecido, desconto
 * que passava do total e pagamento já recebido. Só aparece enquanto há o que conferir.
 */
export function OrderFromSite({
  order,
  amount,
}: {
  order: OrderDto;
  amount: (minor: string | bigint) => string;
}) {
  const usd = useUsd(order.currency);
  const money = (minor: string) => withUsd(amount(minor), usd(minor));
  const { external } = order;
  if (!external) return null;
  const draft = order.lifecycle === 'draft';
  const paid =
    external.paid && order.payments.length === 0 && order.lifecycle !== 'cancelled'
      ? external.paid
      : null;
  if (!draft && !paid) return null;

  return (
    <div className="mb-4 rounded-md bg-accent-subtle px-4 py-3 text-[14px]">
      {draft ? (
        <>
          <p className="font-semibold">
            Pedido recebido de {sourceLabel(external.source)}, nº {external.reference}
          </p>
          <p>Confira o que veio e confirme o pedido. Para mudar algo, use Editar.</p>
          {external.unmatched.length > 0 ? (
            <div className="mt-2">
              <p className="font-semibold">Itens que a Ordely não colocou no pedido:</p>
              <ul className="list-disc pl-5">
                {external.unmatched.map((item) => (
                  <li key={`${item.sku}-${item.quantity}-${item.unitPriceMinor}`}>
                    {item.quantity}x {item.name ?? item.sku} ({item.sku}),{' '}
                    {money(item.unitPriceMinor)} cada.{' '}
                    {item.reason === 'inactive'
                      ? 'O produto está inativo.'
                      : 'Nenhum produto tem este SKU.'}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {external.discountIgnored ? (
            <p className="mt-2">
              O desconto do site passava do total dos itens e não foi aplicado.
            </p>
          ) : null}
        </>
      ) : null}
      {paid ? (
        <p className={draft ? 'mt-2' : ''}>
          {draft
            ? `O site informou um pagamento de ${money(paid.amountMinor)} (${paymentMethodLabels[paid.method]}). Depois de confirmar o pedido, registre-o em Registrar pagamento.`
            : `O site informou um pagamento de ${money(paid.amountMinor)} (${paymentMethodLabels[paid.method]}) que ainda não está registrado. Use Registrar pagamento.`}
        </p>
      ) : null}
    </div>
  );
}
