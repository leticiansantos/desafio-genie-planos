import { z } from 'zod';

/**
 * Measured gain of a Genie Pitch case: the indicator, its baseline and goal, and who validates the gain (the area manager).
 * Pure functions here: the inscription, the pitch summary, the Ganhos tab and the tests use the same rules.
 */
export const UNIDADES_GANHO = ['horas_semana', 'reais_mes', 'percentual', 'outra'] as const;
export type UnidadeGanho = (typeof UNIDADES_GANHO)[number];
/** Weeks in a month (52 / 12): turns hours per week into hours per month. */
export const SEMANAS_POR_MES = 52 / 12;

/** Optional block of the sign-up "Como vamos medir o ganho". Empty fields are stored as null. */
export const GanhoSchema = z.object({
  indicador: z.string().trim().max(160).default(''),
  unidade: z.enum(UNIDADES_GANHO).nullable().default(null),
  linhaBase: z.number().min(0).max(1e12).nullable().default(null),
  meta: z.number().min(0).max(1e12).nullable().default(null),
  validador: z.string().trim().max(120).default(''),
}).nullable().default(null);
export type Ganho = z.infer<typeof GanhoSchema>;

/** The person's own measurement, passed to the panel and to the summary of the pitch. */
export interface ContextoGanho { indicador: string | null; unidade: string | null; linhaBase: number | null; meta: number | null; validador: string | null }

/**
 * Monthly value in R$ of a gain in its unit. Null when the unit does not turn into money (percentage, other) or when the
 * value of the hour is not configured: the Ganhos tab then says so instead of showing a guess.
 */
export function ganhoEmReais(valor: number | null | undefined, unidade: string | null | undefined, valorHora: number | null): number | null {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return null;
  if (unidade === 'reais_mes') return valor;
  if (unidade === 'horas_semana') return valorHora !== null && valorHora > 0 ? valor * SEMANAS_POR_MES * valorHora : null;
  return null;
}

export type StatusGanho = 'validado' | 'estimado' | 'sem_estimativa';
/** Validated by an ambassador beats estimated by the pitch; without an estimate there is nothing to validate yet. */
export function statusGanho(temEstimativa: boolean, validadoEm: string | null): StatusGanho {
  if (validadoEm) return 'validado';
  return temEstimativa ? 'estimado' : 'sem_estimativa';
}

export interface CasoGanho { area: string; ganhoReais: number | null; validado: boolean; comLinhaBase: boolean }
export interface AreaGanho { area: string; casos: number; comLinhaBase: number; validados: number; estimadoReais: number; validadoReais: number }

/** Totals per area (monthly R$). Areas with the biggest estimated gain come first. */
export function agregarAreas(casos: CasoGanho[]): AreaGanho[] {
  const porArea = new Map<string, AreaGanho>();
  for (const c of casos) {
    const a = porArea.get(c.area) ?? { area: c.area, casos: 0, comLinhaBase: 0, validados: 0, estimadoReais: 0, validadoReais: 0 };
    a.casos += 1;
    if (c.comLinhaBase) a.comLinhaBase += 1;
    if (c.validado) a.validados += 1;
    if (c.ganhoReais !== null) {
      a.estimadoReais += c.ganhoReais;
      if (c.validado) a.validadoReais += c.ganhoReais;
    }
    porArea.set(c.area, a);
  }
  return [...porArea.values()].sort((x, y) => y.estimadoReais - x.estimadoReais || x.area.localeCompare(y.area));
}

/** Estimated gain per R$ of warehouse cost in the month; null when either side is missing (no cost read, no gain). */
export function razaoGanhoCusto(ganhoReais: number, custoReais: number | null): number | null {
  if (custoReais === null || custoReais <= 0 || ganhoReais <= 0) return null;
  return ganhoReais / custoReais;
}
