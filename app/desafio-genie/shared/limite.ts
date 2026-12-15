/**
 * Daily question limit per person (questions to Genie One and to the general agent). Ambassadors are not limited.
 * The message is the same text the server sends; server/textos.ts translates it.
 */
export const MSG_LIMITE = 'Você já fez as perguntas de hoje. Volte amanhã. Para perguntas que se repetem, use um painel ou um agente que já mostra essa resposta.';

/** Limit 0 means no limit. */
export function limiteAtingido(enviadas: number, limite: number): boolean {
  return limite > 0 && enviadas >= limite;
}

/** Whole number from 0 to 1000 (anything else becomes 0, no limit). */
export function limiteValido(v: unknown): number {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 1000 ? n : 0;
}
