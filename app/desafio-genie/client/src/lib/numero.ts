/**
 * Number typed in Brazilian or English style: "6", "6,5", "1.500" (thousands with dots) and "1.500,5". A dot as decimal
 * separator ("2.5") is refused: the field is pt-BR, so it reads as thousands only when followed by three digits.
 */
const FORMATO = /^\d+(\.\d{3})*(,\d+)?$/;
const LIMITE = 1e12;

/** Parses the text. Empty is valid and gives null; anything that is not a non-negative number is invalid. */
export function parseNumero(v: string): { valor: number | null; valido: boolean } {
  const s = v.trim();
  if (s === '') return { valor: null, valido: true };
  if (!FORMATO.test(s)) return { valor: null, valido: false };
  const n = Number(s.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) && n <= LIMITE ? { valor: n, valido: true } : { valor: null, valido: false };
}

/** Number of the text, or null when empty or invalid (use parseNumero to tell them apart). */
export const numeroDe = (v: string): number | null => parseNumero(v).valor;

/** Message under a number field that does not parse. */
export const MSG_NUMERO = 'Use só números, ex.: 6 ou 6,5.';
