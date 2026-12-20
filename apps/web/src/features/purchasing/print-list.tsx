import type { CycleDto } from '@ordely/contracts';
import { Paper, PaperFigures, paperDate } from '@/components/paper';
import { useSession } from '@/features/session/session-gate';
import { byCategory, waitingFor } from './list-logic';

/**
 * A lista no papel (DESIGN §9). Aberta, é o que falta comprar, com caixas para marcar; fechada, é
 * o que foi comprado e quanto custou.
 */
export function PrintList({
  cycle,
  amount,
}: {
  cycle: CycleDto;
  amount: (minor: string | bigint) => string;
}) {
  const { organization } = useSession();
  const open = cycle.status === 'open';
  const rows = cycle.rows.filter((row) =>
    open ? row.missing > 0 && !row.unavailable : row.needed > 0 || row.bought > 0,
  );
  const units = rows.reduce((sum, row) => sum + (open ? row.missing : row.bought), 0);
  return (
    <Paper
      aria-hidden
      className="print-list"
      store={organization}
      title={cycle.name}
      lines={[
        open ? 'Lista de compras' : 'Lista de compras fechada',
        `Início em ${paperDate(new Date(`${cycle.startsOn}T12:00:00`))}`,
        `Impressa em ${paperDate(new Date())}`,
      ]}
    >
      {rows.length === 0 ? (
        <p className="pt-6">
          {open ? 'Não falta comprar nada.' : 'Nenhum produto foi comprado nesta lista.'}
        </p>
      ) : (
        <>
          <PaperFigures
            figures={[
              { label: open ? 'Produtos a comprar' : 'Produtos', value: rows.length },
              { label: open ? 'Unidades que faltam' : 'Unidades compradas', value: units },
              open
                ? { label: 'Pedidos na lista', value: cycle.orders.length }
                : { label: 'Gasto nas compras', value: amount(cycle.spentMinor) },
            ]}
          />
          <table>
            <thead>
              <tr>
                {open ? (
                  <>
                    <th scope="col" className="w-8">
                      <span className="sr-only">Comprado</span>
                    </th>
                    <th scope="col" className="w-12 text-right">
                      Qtd.
                    </th>
                    <th scope="col">Produto</th>
                    <th scope="col" className="w-2/5">
                      Para quem
                    </th>
                  </>
                ) : (
                  <>
                    <th scope="col">Produto</th>
                    <th scope="col" className="w-20 text-right">
                      Pedido
                    </th>
                    <th scope="col" className="w-24 text-right">
                      Comprado
                    </th>
                    <th scope="col" className="w-32 text-right">
                      Gasto
                    </th>
                  </>
                )}
              </tr>
            </thead>
            {byCategory(rows).map(([category, group]) => (
              <tbody key={category}>
                <tr className="paper-group">
                  <th scope="colgroup" colSpan={4}>
                    {category}
                  </th>
                </tr>
                {group.map((row) => {
                  const product = (
                    <td>
                      <strong>{row.name}</strong>
                      <span className="paper-muted block">{row.sku}</span>
                    </td>
                  );
                  return open ? (
                    <tr key={row.productId}>
                      <td>
                        <span className="paper-box" />
                      </td>
                      <td className="text-right text-[13pt] font-semibold">{row.missing}</td>
                      {product}
                      <td>{waitingFor(row)}</td>
                    </tr>
                  ) : (
                    <tr key={row.productId}>
                      {product}
                      <td className="text-right">{row.needed}</td>
                      <td className="text-right">{row.bought}</td>
                      <td className="text-right font-semibold">{amount(row.spentMinor)}</td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </>
      )}
    </Paper>
  );
}
