/**
 * Inventory of Genie rooms (spaces): classification from the last use. Read only: the app never changes or deletes a room.
 */
export type ClassificacaoSala = 'manter' | 'revisar' | 'candidata_arquivar' | 'sem_dados';

export interface UsoSala { ultimoUso: string | null; perguntas30: number; pessoas30: number; perguntas90: number; pessoas90: number }

/** Names that look like a test, copy or old room. */
const NOME_SUSPEITO = /(teste|test|c[oó]pia|copy|\bv\d+\b|\bold\b|antigo)/i;

const diasEntre = (ini: string, fim: string) => Math.round((Date.parse(`${fim}T12:00:00Z`) - Date.parse(`${ini}T12:00:00Z`)) / 86_400_000);

/**
 * manter: used in the last 60 days. revisar: no use for more than 60 days. candidata_arquivar: no use in the 90 days read, or a
 * test/copy/old name with no use for more than 60 days. sem_dados: the audit could not be read.
 * `hoje` is the day of the reading (YYYY-MM-DD).
 */
export function classificarSala(titulo: string, uso: UsoSala | null, hoje: string): { classificacao: ClassificacaoSala; motivo: string } {
  if (!uso) return { classificacao: 'sem_dados', motivo: 'Uso indisponível' };
  const dias = uso.ultimoUso ? diasEntre(uso.ultimoUso, hoje) : Infinity;
  if (dias > 90) return { classificacao: 'candidata_arquivar', motivo: 'Sem uso nos últimos 90 dias' };
  if (dias > 60 && NOME_SUSPEITO.test(titulo)) return { classificacao: 'candidata_arquivar', motivo: 'Nome de teste ou cópia e sem uso há mais de 60 dias' };
  if (dias > 60) return { classificacao: 'revisar', motivo: 'Sem uso há mais de 60 dias' };
  return { classificacao: 'manter', motivo: 'Uso nos últimos 60 dias' };
}
