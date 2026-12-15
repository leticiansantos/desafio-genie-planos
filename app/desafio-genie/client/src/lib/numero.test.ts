import { describe, expect, it } from 'vitest';
import { numeroDe, parseNumero } from './numero';

describe('número digitado em pt-BR', () => {
  it('reads plain and decimal-comma numbers', () => {
    expect(numeroDe('6')).toBe(6);
    expect(numeroDe('2,5')).toBe(2.5);
    expect(numeroDe(' 6,5 ')).toBe(6.5);
  });
  it('reads dots as thousands when they group three digits', () => {
    expect(numeroDe('1.500')).toBe(1500);
    expect(numeroDe('1.500,5')).toBe(1500.5);
    expect(numeroDe('1.234.567')).toBe(1234567);
  });
  it('refuses letters, dot decimals, signs and two commas', () => {
    expect(parseNumero('abc')).toEqual({ valor: null, valido: false });
    expect(parseNumero('2.5')).toEqual({ valor: null, valido: false });
    expect(parseNumero('-3')).toEqual({ valor: null, valido: false });
    expect(parseNumero('1,2,3')).toEqual({ valor: null, valido: false });
    expect(parseNumero('1.5')).toEqual({ valor: null, valido: false });
  });
  it('empty is valid and means no number', () => {
    expect(parseNumero('  ')).toEqual({ valor: null, valido: true });
    expect(numeroDe('')).toBeNull();
  });
});
