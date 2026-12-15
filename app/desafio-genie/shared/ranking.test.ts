import { describe, expect, it } from 'vitest';
import { dataHoraBrasilia, ordenarRanking, rankingDePitches } from './ranking';

const A = 'ana@arcelormittal.com.br';
const B = 'bruno@arcelormittal.com.br';
const C = 'carla@arcelormittal.com.br';
const Z = 'zeca@arcelormittal.com.br';

describe('ordenarRanking', () => {
  it('breaks a score tie by the earlier time', () => {
    const r = ordenarRanking([
      { email: A, nota: 90, em: '2027-01-10T15:00:00.000Z' },
      { email: B, nota: 90, em: '2027-01-10T14:00:00.000Z' },
      { email: C, nota: 95, em: '2027-01-12T10:00:00.000Z' },
    ]);
    expect(r.map((x) => x.email)).toEqual([C, B, A]);
  });
  it('falls back to the email when score and time are equal', () => {
    const e = '2027-01-10T14:00:00.000Z';
    expect(ordenarRanking([{ email: Z, nota: 80, em: e }, { email: A, nota: 80, em: e }]).map((x) => x.email)).toEqual([A, Z]);
  });
  it('compares instants, not strings (different offsets)', () => {
    const r = ordenarRanking([
      { email: A, nota: 80, em: '2027-01-10T12:00:00-03:00' }, // 15:00Z
      { email: B, nota: 80, em: '2027-01-10T14:30:00Z' },
    ]);
    expect(r[0].email).toBe(B);
  });
  it('puts a missing time after a known one', () => {
    expect(ordenarRanking([{ email: A, nota: 80, em: '' }, { email: B, nota: 80, em: '2027-01-10T14:30:00Z' }])[0].email).toBe(B);
  });
});

describe('dataHoraBrasilia', () => {
  it('formats in Brasília time', () => {
    expect(dataHoraBrasilia('2027-01-10T02:05:00.000Z')).toBe('09/01/2027 23:05');
    expect(dataHoraBrasilia('nope')).toBe('');
    expect(dataHoraBrasilia('')).toBe('');
  });
});

describe('rankingDePitches', () => {
  it('uses the earliest pitch when one person has two with the same score', () => {
    const r = rankingDePitches([
      { email: A, nota: 90, em: '2027-01-12T10:00:00.000Z' },
      { email: A, nota: 90, em: '2027-01-10T10:00:00.000Z' },
      { email: A, nota: 70, em: '2027-01-01T10:00:00.000Z' },
      { email: B, nota: 90, em: '2027-01-11T10:00:00.000Z' },
    ]);
    expect(r).toEqual([
      { email: A, nota: 90, em: '2027-01-10T10:00:00.000Z' },
      { email: B, nota: 90, em: '2027-01-11T10:00:00.000Z' },
    ]);
  });
  it('keeps the time of the best score as notaEm', () => {
    expect(rankingDePitches([{ email: A, nota: 85, em: '2027-01-10T10:00:00.000Z' }])[0].em).toBe('2027-01-10T10:00:00.000Z');
  });
});
