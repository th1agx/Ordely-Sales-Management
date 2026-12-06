import { describe, expect, it } from 'vitest';
import {
  documentKind,
  hideDocument,
  isCompletePhone,
  isValidDocument,
  maskDocument,
  maskPhone,
  normalizeDocument,
} from './document.js';
import { addressLines, composeAddress, isCompletePostalCode, maskPostalCode } from './address.js';

describe('isValidDocument', () => {
  it.each([
    ['529.982.247-25', true],
    ['52998224725', true],
    ['529.982.247-24', false],
    ['111.111.111-11', false],
    ['11.222.333/0001-81', true],
    ['11222333000181', true],
    ['11.222.333/0001-82', false],
    ['00.000.000/0000-00', false],
    // CNPJ alfanumérico, o exemplo da Receita Federal.
    ['12.ABC.345/01DE-35', true],
    ['12abc34501de35', true],
    ['12.ABC.345/01DE-36', false],
    ['1234', false],
    ['', false],
  ])('%s → %s', (input, expected) => expect(isValidDocument(input)).toBe(expected));
});

describe('documentKind', () => {
  it('tells CPF from CNPJ by length', () => {
    expect(documentKind('529.982.247-25')).toBe('cpf');
    expect(documentKind('12.ABC.345/01DE-35')).toBe('cnpj');
    expect(documentKind('123')).toBeNull();
  });
});

describe('normalizeDocument', () => {
  it('keeps letters and digits in upper case', () => {
    expect(normalizeDocument(' 12.abc.345/01de-35 ')).toBe('12ABC34501DE35');
  });
});

describe('maskDocument', () => {
  it.each([
    ['5', '5'],
    ['5299', '529.9'],
    ['5299822', '529.982.2'],
    ['52998224725', '529.982.247-25'],
    ['112223330001', '11.222.333/0001'],
    ['11222333000181', '11.222.333/0001-81'],
    ['112223330001819', '11.222.333/0001-81'],
    ['12abc', '12.ABC'],
    ['12ABC34501DE35', '12.ABC.345/01DE-35'],
  ])('%s → %s', (input, expected) => expect(maskDocument(input)).toBe(expected));
});

describe('maskPhone', () => {
  it.each([
    ['', ''],
    ['3', '(3'],
    ['31', '(31'],
    ['313', '(31) 3'],
    ['3131421234', '(31) 3142-1234'],
    ['31999887766', '(31) 99988-7766'],
    ['319998877665', '(31) 99988-7766'],
    ['(31) 99988-7766', '(31) 99988-7766'],
    ['+1 415 555', '+1 415 555'],
  ])('%s → %s', (input, expected) => expect(maskPhone(input)).toBe(expected));
});

describe('isCompletePhone', () => {
  it.each([
    ['(31) 3142-1234', true],
    ['(31) 99988-7766', true],
    ['313142', false],
    ['+1 415 555 0100', true],
    ['+12', false],
  ])('%s → %s', (input, expected) => expect(isCompletePhone(input)).toBe(expected));
});

describe('address', () => {
  it('masks the postal code', () => {
    expect(maskPostalCode('30110')).toBe('30110');
    expect(maskPostalCode('30110000')).toBe('30110-000');
    expect(maskPostalCode('30110-0009')).toBe('30110-000');
    expect(isCompletePostalCode('30110-000')).toBe(true);
    expect(isCompletePostalCode('3011')).toBe(false);
  });

  it('composes one line from the parts', () => {
    expect(
      composeAddress({
        postalCode: '30110000',
        street: 'Rua das Flores',
        number: '120',
        complement: 'apto 3',
        district: 'Centro',
        city: 'Belo Horizonte',
        state: 'mg',
      }),
    ).toBe('Rua das Flores, 120 - apto 3, Centro, Belo Horizonte - MG, 30110-000');
    expect(composeAddress({ street: 'Rua A', number: '' })).toBe('Rua A');
    expect(composeAddress({})).toBeNull();
  });
});

describe('hideDocument', () => {
  it('hides the start and the check digits', () => {
    expect(hideDocument('52998224725')).toBe('***.982.247-**');
    expect(hideDocument('11222333000181')).toBe('**.222.333/0001-**');
  });
});

describe('addressLines', () => {
  it('splits the address into lines', () => {
    expect(
      addressLines({
        postalCode: '30110000',
        street: 'Rua das Flores',
        number: '120',
        complement: 'apto 3',
        district: 'Centro',
        city: 'Belo Horizonte',
        state: 'mg',
      }),
    ).toEqual(['Rua das Flores, 120 - apto 3', 'Centro', 'Belo Horizonte - MG', 'CEP 30110-000']);
  });

  it('falls back to the old one-line address, or to nothing', () => {
    expect(addressLines({ address: 'Rua Velha, 1' })).toEqual(['Rua Velha, 1']);
    expect(addressLines({})).toEqual([]);
  });
});
