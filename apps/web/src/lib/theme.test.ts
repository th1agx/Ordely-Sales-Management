import { describe, expect, it } from 'vitest';
import { oppositeTheme, parseTheme } from './theme';

describe('tema', () => {
  it('sem escolha, inverte o tema do sistema', () => {
    expect(oppositeTheme(undefined, false)).toBe('dark');
    expect(oppositeTheme(undefined, true)).toBe('light');
  });

  it('com escolha, ela vale mais que o sistema', () => {
    expect(oppositeTheme('dark', false)).toBe('light');
    expect(oppositeTheme('light', true)).toBe('dark');
  });

  it('ignora valor desconhecido no cookie', () => {
    expect(parseTheme('azul')).toBeUndefined();
    expect(parseTheme(undefined)).toBeUndefined();
    expect(parseTheme('dark')).toBe('dark');
  });
});
