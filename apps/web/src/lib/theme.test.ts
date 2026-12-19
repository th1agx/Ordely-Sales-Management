import { describe, expect, it } from 'vitest';
import { oppositeTheme, parseTheme } from './theme';

describe('tema', () => {
  it('sem escolha, ou com valor desconhecido no cookie, é escuro', () => {
    expect(parseTheme(undefined)).toBe('dark');
    expect(parseTheme('azul')).toBe('dark');
  });

  it('respeita a escolha guardada', () => {
    expect(parseTheme('light')).toBe('light');
    expect(parseTheme('dark')).toBe('dark');
  });

  it('o botão leva ao outro tema', () => {
    expect(oppositeTheme('dark')).toBe('light');
    expect(oppositeTheme('light')).toBe('dark');
  });
});
