import type { CycleRowDto } from '@ordely/contracts';
import { describe, expect, it } from 'vitest';
import { filterTabs } from './list-logic';

const row = (over: Partial<CycleRowDto>) =>
  ({ unavailable: false, missing: 0, state: 'bought', ...over }) as CycleRowDto;

describe('filterTabs', () => {
  it('esconde as situações sem nenhum produto e mantém Todos', () => {
    const tabs = filterTabs([row({}), row({})], 'all');
    expect(tabs.map(({ value, count }) => [value, count])).toEqual([
      ['bought', 2],
      ['all', 2],
    ]);
  });

  it('mantém a aba escolhida mesmo vazia', () => {
    expect(filterTabs([row({})], 'missing').map(({ value }) => value)).toEqual([
      'missing',
      'bought',
      'all',
    ]);
  });
});
