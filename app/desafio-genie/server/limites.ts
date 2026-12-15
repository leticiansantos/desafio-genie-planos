import type { Application, Request, Response } from 'express';

/**
 * Daily question limit per person. Counts each question sent to Genie One (/api/dados/perguntar) or to the general agent
 * (/api/agente/perguntar) before it reaches Genie, so the cost is never incurred past the limit. Ambassadors are not limited.
 * The app only sees the questions made through the app: the AI Gateway and budget policies cover the rest (docs/04).
 */
/** Default daily limit from the install (0 = none). An invalid value is logged and ignored: no limit. */
function limitePadrao(): number {
  const bruto = (process.env.LIMITE_PERGUNTAS_DIA ?? '').trim();
  if (bruto === '') return 0;
  const n = Number(bruto);
  if (Number.isInteger(n) && n >= 0 && n <= 1000) return n;
  console.warn(`[limites] LIMITE_PERGUNTAS_DIA inválido (${bruto.slice(0, 20)}): use um inteiro de 0 a 1000. Sem limite até corrigir.`);
  return 0;
}
export const LIMITE_PADRAO = limitePadrao();

export const LIMITE_DDL = (S: string) => [
  // One row per person and day: sent questions, and attempts refused by the limit (for the ambassadors' list).
  `CREATE TABLE IF NOT EXISTS ${S}.limite_perguntas (email TEXT NOT NULL, dia DATE NOT NULL, enviadas INT NOT NULL DEFAULT 0,
     bloqueadas INT NOT NULL DEFAULT 0, PRIMARY KEY (email, dia))`,
];

type Q = (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;

/** Gives one question back to the allowance when the question did not reach Genie (the downstream call failed). */
export async function devolverPergunta(q: Q, S: string, email: string, dia: string): Promise<void> {
  await q(`UPDATE ${S}.limite_perguntas SET enviadas = enviadas - 1 WHERE email = $1 AND dia = $2::date AND enviadas > 0`, [email, dia]);
}

/** Takes one question of the day from the allowance. Returns false (and counts the refusal) when the limit is already reached. */
export async function reservarPergunta(q: Q, S: string, email: string, dia: string, limite: number): Promise<boolean> {
  if (limite <= 0) return true;
  const ok = await q(`INSERT INTO ${S}.limite_perguntas (email, dia, enviadas) VALUES ($1, $2::date, 1)
    ON CONFLICT (email, dia) DO UPDATE SET enviadas = ${S}.limite_perguntas.enviadas + 1
    WHERE ${S}.limite_perguntas.enviadas < $3 RETURNING enviadas`, [email, dia, limite]);
  if (ok.rows.length) return true;
  await q(`INSERT INTO ${S}.limite_perguntas (email, dia, bloqueadas) VALUES ($1, $2::date, 1)
    ON CONFLICT (email, dia) DO UPDATE SET bloqueadas = ${S}.limite_perguntas.bloqueadas + 1`, [email, dia]);
  return false;
}

interface Ctx {
  q: Q; S: string; guard: (req: Request, res: Response) => boolean; wrap: (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response) => Promise<void>;
  hoje: () => string;
}

/** Ambassadors: who reached the limit today (read by the Uso do Genie tab). */
export function rotasLimites(app: Application, { q, S, guard, wrap, hoje }: Ctx): void {
  app.get('/api/admin/limite-hoje', wrap(async (req, res) => {
    if (!guard(req, res)) return;
    const dia = hoje();
    const { rows } = await q(`SELECT l.email, pa.nome, pa.area, l.enviadas, l.bloqueadas FROM ${S}.limite_perguntas l
      LEFT JOIN ${S}.participante pa USING (email) WHERE l.dia = $1::date AND l.bloqueadas > 0 ORDER BY l.bloqueadas DESC, l.email`, [dia]);
    const txt = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
    res.json({ dia, pessoas: rows.map((r) => ({ email: txt(r.email), nome: txt(r.nome) || txt(r.email), area: txt(r.area),
      enviadas: Number(r.enviadas ?? 0), bloqueadas: Number(r.bloqueadas ?? 0) })) });
  }));
}
