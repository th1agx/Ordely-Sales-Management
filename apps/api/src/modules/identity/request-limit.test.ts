import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import { clientAddress } from './request-limit.js';

const request = (forwarded: string | string[] | undefined, remote = '10.0.0.1') =>
  ({
    headers: forwarded === undefined ? {} : { 'x-forwarded-for': forwarded },
    socket: { remoteAddress: remote },
  }) as unknown as Request;

describe('clientAddress', () => {
  it('usa o único valor que o proxy informa', () => {
    expect(clientAddress(request('203.0.113.9'))).toBe('203.0.113.9');
  });

  it('ignora o que o cliente escreveu antes do proxy', () => {
    expect(clientAddress(request('1.2.3.4, 203.0.113.9'))).toBe('203.0.113.9');
    expect(clientAddress(request('9.9.9.9,8.8.8.8 , 203.0.113.9'))).toBe('203.0.113.9');
  });

  it('muda o cabeçalho do cliente sem mudar quem é contado', () => {
    const first = clientAddress(request('1.1.1.1, 203.0.113.9'));
    const second = clientAddress(request('2.2.2.2, 203.0.113.9'));
    expect(first).toBe(second);
  });

  it('junta cabeçalhos repetidos e fica com o último', () => {
    expect(clientAddress(request(['1.2.3.4', '203.0.113.9']))).toBe('203.0.113.9');
  });

  it('cai no endereço da conexão sem o cabeçalho', () => {
    expect(clientAddress(request(undefined, '192.0.2.7'))).toBe('192.0.2.7');
    expect(clientAddress(request('', '192.0.2.7'))).toBe('192.0.2.7');
  });
});
