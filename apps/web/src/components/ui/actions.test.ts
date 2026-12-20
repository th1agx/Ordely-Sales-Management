import { describe, expect, it } from 'vitest';
import { splitActions } from './actions';

const labels = (list: { label: string }[]) => list.map((action) => action.label);

describe('screen actions', () => {
  it('keeps up to two actions in sight', () => {
    const two = [{ label: 'Categorias' }, { label: 'Novo produto', primary: true }];
    expect(splitActions(two)).toEqual({ visible: two, grouped: [] });
  });

  it('keeps only the main action out when there are more', () => {
    const { visible, grouped } = splitActions([
      { label: 'Confirmar entrega', primary: true },
      { label: 'Registrar pagamento', primary: true },
      { label: 'Editar' },
    ]);
    expect(labels(visible)).toEqual(['Confirmar entrega']);
    expect(labels(grouped)).toEqual(['Registrar pagamento', 'Editar']);
  });

  it('groups everything when no action leads', () => {
    const { visible, grouped } = splitActions<{ label: string; primary?: boolean }>([
      { label: 'Exportar planilha' },
      { label: 'Imprimir' },
      { label: 'Compartilhar' },
    ]);
    expect(visible).toEqual([]);
    expect(grouped).toHaveLength(3);
  });
});
