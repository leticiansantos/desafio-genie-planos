import { describe, expect, it, vi } from 'vitest';
import { devolverPergunta, reservarPergunta } from './limites';

type Rows = Record<string, unknown>[];
/** Mock of the query function: answers each call from a script of results, and records the SQL and parameters. */
function mockQ(respostas: Rows[]) {
  const chamadas: { sql: string; params: unknown[] }[] = [];
  const q = vi.fn((sql: string, params: unknown[] = []) => {
    chamadas.push({ sql, params });
    return Promise.resolve({ rows: respostas.shift() ?? [] });
  });
  return { q, chamadas };
}
const DIA = '2026-12-08';

describe('reservarPergunta', () => {
  it('limit 0 means no limit: allowed and no query at all', async () => {
    const { q, chamadas } = mockQ([]);
    expect(await reservarPergunta(q, 'desafio', 'ana@x.com', DIA, 0)).toBe(true);
    expect(chamadas).toHaveLength(0);
  });

  it('limit 1: the first question takes the only slot and is allowed', async () => {
    const { q, chamadas } = mockQ([[{ enviadas: 1 }]]);
    expect(await reservarPergunta(q, 'desafio', 'ana@x.com', DIA, 1)).toBe(true);
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0].sql).toContain('enviadas < $3');
    expect(chamadas[0].params).toEqual(['ana@x.com', DIA, 1]);
  });

  it('limit 1: the second question finds the slot taken (conflict branch) and is refused and counted as blocked', async () => {
    const { q, chamadas } = mockQ([[], []]);
    expect(await reservarPergunta(q, 'desafio', 'ana@x.com', DIA, 1)).toBe(false);
    expect(chamadas).toHaveLength(2);
    expect(chamadas[1].sql).toContain('bloqueadas = ');
    expect(chamadas[1].params).toEqual(['ana@x.com', DIA]);
  });

  it('a conflict with room left (the row exists below the limit) is allowed', async () => {
    const { q } = mockQ([[{ enviadas: 3 }]]);
    expect(await reservarPergunta(q, 'desafio', 'ana@x.com', DIA, 5)).toBe(true);
  });
});

describe('devolverPergunta', () => {
  it('gives one question back, never below zero, for the person and the day', async () => {
    const { q, chamadas } = mockQ([]);
    await devolverPergunta(q, 'desafio', 'ana@x.com', DIA);
    expect(chamadas[0].sql).toContain('enviadas = enviadas - 1');
    expect(chamadas[0].sql).toContain('enviadas > 0');
    expect(chamadas[0].params).toEqual(['ana@x.com', DIA]);
  });
});
