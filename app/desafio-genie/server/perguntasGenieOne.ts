import { filtroWorkspaces, sqlSp, sysAudit } from './usoGenie';

/** Questions per person (lower-case e-mail) and month ('AAAA-MM'). */
export type PerguntasPorMes = Map<string, Record<string, number>>;

const MES = /^\d{4}-\d{2}$/;
const cache = new Map<string, { em: number; v: Promise<PerguntasPorMes | null> }>();
/** Test hook: forgets the cached counts. */
export function limparCachePerguntas() { cache.clear(); }

/**
 * Genie One questions per person in the given months (Brasília time), from the audit view: they include the questions asked
 * outside the app (a Genie One tab). null when the system tables cannot be read yet (the caller falls back to the app).
 * Cached for 10 minutes; a failure is not cached, so the next call tries again.
 */
export function perguntasGenieOne(meses: string[]): Promise<PerguntasPorMes | null> {
  const ms = [...new Set(meses)].sort();
  if (!ms.length || !ms.every((m) => MES.test(m))) return Promise.resolve(null);
  const chave = ms.join(',');
  const c = cache.get(chave);
  if (c && Date.now() - c.em < 600_000) return c.v;
  const v: Promise<PerguntasPorMes | null> = (async () => {
    try {
      const audit = await sysAudit();
      // event_date is UTC: one day before the first month covers its first hours in Brasília time.
      const rows = await sqlSp(`SELECT lower(user_identity.email) AS email, date_format(from_utc_timestamp(event_time, 'America/Sao_Paulo'), 'yyyy-MM') AS mes, COUNT(*) AS n
        FROM ${audit}
        WHERE action_name = 'createGenieChatResponse' AND response.status_code = 200 AND user_identity.email LIKE '%@%'
          AND event_date BETWEEN date_sub(CAST(:ini AS DATE), 1) AND last_day(CAST(:fim AS DATE))${filtroWorkspaces()}
        GROUP BY ALL`, [{ name: 'ini', value: `${ms[0]}-01` }, { name: 'fim', value: `${ms[ms.length - 1]}-01` }]);
      const mapa: PerguntasPorMes = new Map();
      for (const r of rows) {
        const e = String(r[0] ?? ''); const m = String(r[1] ?? '');
        if (!e || !ms.includes(m)) continue;
        const x = mapa.get(e) ?? {}; x[m] = (x[m] ?? 0) + Number(r[2] ?? 0); mapa.set(e, x);
      }
      return mapa;
    } catch (e) {
      console.warn('[uso] perguntas ao Genie One pelas tabelas de sistema:', (e as Error).message.slice(0, 200));
      cache.delete(chave);
      return null;
    }
  })();
  cache.set(chave, { em: Date.now(), v });
  return v;
}
