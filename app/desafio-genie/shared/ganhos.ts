import { z } from 'zod';

/**
 * Measured gain of a Genie Pitch case: the indicator, its baseline and goal, and who validates the gain (the area manager).
 * Pure functions here: the inscription, the pitch summary, the Ganhos tab and the tests use the same rules.
 */
export const UNIDADES_GANHO = ['horas_semana', 'percentual', 'outra'] as const;
export type UnidadeGanho = (typeof UNIDADES_GANHO)[number];
/** Unit of a stored gain. Units of older versions (reais per month) become "outra": the value stays, without a money unit. */
export function unidadeGanho(unidade: string | null | undefined): string {
  if (!unidade) return '';
  return (UNIDADES_GANHO as readonly string[]).includes(unidade) ? unidade : 'outra';
}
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

export type StatusGanho = 'validado' | 'estimado' | 'sem_estimativa';
/** Validated by an ambassador beats estimated by the pitch; without an estimate there is nothing to validate yet. */
export function statusGanho(temEstimativa: boolean, validadoEm: string | null): StatusGanho {
  if (validadoEm) return 'validado';
  return temEstimativa ? 'estimado' : 'sem_estimativa';
}

export interface CasoGanho { area: string; validado: boolean; comLinhaBase: boolean }
export interface AreaGanho { area: string; casos: number; comLinhaBase: number; validados: number }

/** Counts per area: cases, cases with a baseline, validated gains. Areas with more cases come first. Gains are not added up:
 * each one is measured in its own unit (hours, percentage, other). */
export function agregarAreas(casos: CasoGanho[]): AreaGanho[] {
  const porArea = new Map<string, AreaGanho>();
  for (const c of casos) {
    const a = porArea.get(c.area) ?? { area: c.area, casos: 0, comLinhaBase: 0, validados: 0 };
    a.casos += 1;
    if (c.comLinhaBase) a.comLinhaBase += 1;
    if (c.validado) a.validados += 1;
    porArea.set(c.area, a);
  }
  return [...porArea.values()].sort((x, y) => y.casos - x.casos || x.area.localeCompare(y.area));
}
