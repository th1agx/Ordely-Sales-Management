import { describe, expect, it } from 'vitest';
import {
  DEMO_STORE_NAME,
  assertLocalApi,
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore: script em JavaScript, sem tipos
} from '../scripts/seed-demo.mjs';

// Não toca em banco: só a trava que impede a demonstração de gravar em servidor de verdade.
describe('demo seed guard', () => {
  it('accepts only local API addresses', () => {
    expect(assertLocalApi('http://localhost:3001')).toBe('http://localhost:3001');
    expect(assertLocalApi('http://127.0.0.1:3001/api')).toBe('http://127.0.0.1:3001');
    expect(assertLocalApi('http://[::1]:3001')).toBe('http://[::1]:3001');
  });

  it('refuses anything that is not a local machine', () => {
    for (const url of [
      'https://api.ordely.com.br',
      'https://localhost.evil.test',
      'http://10.0.0.5:3001',
      'http://staging.localhost.example.com',
    ]) {
      expect(() => assertLocalApi(url), url).toThrow(/localhost/);
    }
  });

  it('writes only to the store named for the demo', () => {
    expect(DEMO_STORE_NAME).toBe('Loja de demonstração');
  });
});
