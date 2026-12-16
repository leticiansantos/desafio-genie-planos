import { describe, expect, it } from 'vitest';
import { agregarAreas, statusGanho, unidadeGanho } from './ganhos';
import { limiteAtingido, limiteValido } from './limite';
import { classificarSala } from './salasGenie';

describe('ganho da medição', () => {
  it('keeps the current units and turns the old money unit into other', () => {
    expect(unidadeGanho('horas_semana')).toBe('horas_semana');
    expect(unidadeGanho('percentual')).toBe('percentual');
    expect(unidadeGanho('reais_mes')).toBe('outra');
    expect(unidadeGanho('')).toBe('');
  });
  it('status: validated beats estimated, no estimate means nothing to validate', () => {
    expect(statusGanho(true, '2026-12-08T10:00:00Z')).toBe('validado');
    expect(statusGanho(true, null)).toBe('estimado');
    expect(statusGanho(false, null)).toBe('sem_estimativa');
  });
  it('counts per area, sorted by the number of cases (gains are not added up across units)', () => {
    const areas = agregarAreas([
      { area: 'Qualidade', validado: true, comLinhaBase: true },
      { area: 'Qualidade', validado: false, comLinhaBase: false },
      { area: 'Logística', validado: false, comLinhaBase: true },
      { area: 'Compras', validado: false, comLinhaBase: true },
      { area: 'Compras', validado: false, comLinhaBase: true },
    ]);
    expect(areas.map((a) => a.area)).toEqual(['Compras', 'Qualidade', 'Logística']);
    expect(areas.find((a) => a.area === 'Qualidade')).toEqual({ area: 'Qualidade', casos: 2, comLinhaBase: 1, validados: 1 });
  });
});

describe('limite diário', () => {
  it('zero means no limit', () => {
    expect(limiteAtingido(500, 0)).toBe(false);
    expect(limiteAtingido(29, 30)).toBe(false);
    expect(limiteAtingido(30, 30)).toBe(true);
  });
  it('only whole numbers from 0 to 1000 are accepted', () => {
    expect(limiteValido(30)).toBe(30);
    expect(limiteValido('30')).toBe(30);
    expect(limiteValido(2.5)).toBe(0);
    expect(limiteValido(-1)).toBe(0);
    expect(limiteValido(5000)).toBe(0);
    expect(limiteValido('abc')).toBe(0);
  });
});

describe('inventário de salas Genie', () => {
  const hoje = '2026-12-07';
  const uso = (ultimoUso: string | null) => ({ ultimoUso, perguntas30: 0, pessoas30: 0, perguntas90: 0, pessoas90: 0 });
  it('keeps the rooms used in the last 60 days', () => {
    expect(classificarSala('Vendas', uso('2026-11-20'), hoje).classificacao).toBe('manter');
  });
  it('reviews the rooms without use for more than 60 days', () => {
    expect(classificarSala('Vendas', uso('2026-09-30'), hoje).classificacao).toBe('revisar');
  });
  it('candidates to archive: no use in 90 days, or a test-like name with no use for 60 days', () => {
    expect(classificarSala('Vendas', uso(null), hoje).classificacao).toBe('candidata_arquivar');
    expect(classificarSala('Vendas copia', uso('2026-09-30'), hoje).classificacao).toBe('candidata_arquivar');
    expect(classificarSala('Teste RH', uso('2026-09-30'), hoje).classificacao).toBe('candidata_arquivar');
    expect(classificarSala('Vendas v2', uso('2026-11-30'), hoje).classificacao).toBe('manter');
  });
  it('says when the use could not be read', () => {
    expect(classificarSala('Vendas', null, hoje).classificacao).toBe('sem_dados');
  });
});
