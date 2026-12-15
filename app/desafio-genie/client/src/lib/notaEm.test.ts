import { describe, expect, it } from 'vitest';
import { fmtNotaEm } from './notaEm';

describe('fmtNotaEm', () => {
  it('formats in Brasília time (UTC-3)', () => {
    expect(fmtNotaEm('2026-12-08T17:05:00Z', 'pt')).toBe('08/12 às 14:05');
    expect(fmtNotaEm('2026-12-08T17:05:00Z', 'en')).toBe('12/08 at 14:05');
    expect(fmtNotaEm('2026-12-08T17:05:00Z', 'es')).toBe('08/12 a las 14:05');
  });
  it('rolls the day back across midnight UTC and keeps 00:xx as 00', () => {
    expect(fmtNotaEm('2026-12-09T02:30:00Z', 'pt')).toBe('08/12 às 23:30');
    expect(fmtNotaEm('2026-12-09T03:07:00Z', 'pt')).toBe('09/12 às 00:07');
  });
  it('is empty without a valid date', () => {
    expect(fmtNotaEm('', 'pt')).toBe('');
    expect(fmtNotaEm('nope', 'en')).toBe('');
  });
});
