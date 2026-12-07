import { catalogToDto } from '@ordely/contracts';
import { DEFAULT_CATALOG } from '@ordely/domain';
import { describe, expect, it } from 'vitest';
import { changesOf, minorOf, toCatalog, toDraft } from './plan-draft';

const catalog = catalogToDto(DEFAULT_CATALOG);

describe('formulário dos planos', () => {
  it('lê o preço como se escreve em reais', () => {
    expect(minorOf('39')).toBe('3900');
    expect(minorOf('1.234,5')).toBe('123450');
    expect(minorOf('abc')).toBe('');
  });

  it('vai e volta sem mudar nada', () => {
    expect(toCatalog(toDraft(catalog))).toEqual(catalog);
    expect(changesOf(catalog, catalog)).toEqual([]);
  });

  it('campo em branco é sem limite e aparece na revisão', () => {
    const draft = toDraft(catalog);
    draft.plans.essential.orders = '';
    expect(changesOf(catalog, toCatalog(draft))).toEqual([
      'Essencial, pedidos por mês: 150 → sem limite',
    ]);
  });
});
