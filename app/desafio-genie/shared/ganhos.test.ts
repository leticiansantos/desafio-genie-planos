import { describe, expect, it } from 'vitest';
import { agregarAreas, ganhoEmReais, razaoGanhoCusto, SEMANAS_POR_MES, statusGanho } from './ganhos';
import { limiteAtingido, limiteValido } from './limite';
import { classificarSala } from './salasGenie';

describe('ganho da medição', () => {
  it('converts hours per week into R$ per month with the hour value', () => {
    expect(ganhoEmReais(10, 'horas_semana', 100)).toBeCloseTo(10 * SEMANAS_POR_MES * 100, 6);
  });
  it('does not convert without the hour value, and keeps reais as they are', () => {
    expect(ganhoEmReais(10, 'horas_semana', null)).toBeNull();
    expect(ganhoEmReais(10, 'horas_semana', 0)).toBeNull();
    expect(ganhoEmReais(1500, 'reais_mes', null)).toBe(1500);
  });
  it('gives no R$ for percentage, other units or missing values', () => {
    expect(ganhoEmReais(30, 'percentual', 100)).toBeNull();
    expect(ganhoEmReais(30, 'outra', 100)).toBeNull();
    expect(ganhoEmReais(null, 'reais_mes', 100)).toBeNull();
  });
  it('status: validated beats estimated, no estimate means nothing to validate', () => {
    expect(statusGanho(true, '2026-12-08T10:00:00Z')).toBe('validado');
    expect(statusGanho(true, null)).toBe('estimado');
    expect(statusGanho(false, null)).toBe('sem_estimativa');
  });
  it('aggregates per area, sorted by the estimated gain', () => {
    const areas = agregarAreas([
      { area: 'Qualidade', ganhoReais: 1000, validado: true, comLinhaBase: true },
      { area: 'Qualidade', ganhoReais: 500, validado: false, comLinhaBase: false },
      { area: 'Logística', ganhoReais: null, validado: false, comLinhaBase: true },
      { area: 'Compras', ganhoReais: 2000, validado: false, comLinhaBase: true },
    ]);
    expect(areas.map((a) => a.area)).toEqual(['Compras', 'Qualidade', 'Logística']);
    const q = areas.find((a) => a.area === 'Qualidade')!;
    expect(q).toEqual({ area: 'Qualidade', casos: 2, comLinhaBase: 1, validados: 1, estimadoReais: 1500, validadoReais: 1000 });
  });
  it('ratio only when both the gain and the cost exist', () => {
    expect(razaoGanhoCusto(1000, 200)).toBe(5);
    expect(razaoGanhoCusto(1000, null)).toBeNull();
    expect(razaoGanhoCusto(1000, 0)).toBeNull();
    expect(razaoGanhoCusto(0, 200)).toBeNull();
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
