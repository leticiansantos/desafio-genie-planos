import type { Application, Request, Response } from 'express';
import { celCsv } from '../shared/csv';
import { classificarSala, type ClassificacaoSala, type UsoSala } from '../shared/salasGenie';
import { ErroDados, host, tokenDe } from './genieOne';
import { filtroWorkspaces, sqlSp, sysAudit } from './usoGenie';

/**
 * Genie rooms inventory (read only, ambassadors): the spaces the ambassador can see (listed with the ambassador's own token,
 * OBO scope genie) with their use in the last 90 days from the filtered audit view. Nothing is changed or deleted.
 */
interface Ctx {
  guard: (req: Request, res: Response) => boolean;
  wrap: (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response) => Promise<void>;
  hoje: () => string;
}

interface SpaceApi { space_id?: string; title?: string; description?: string; warehouse_id?: string }
interface ListaApi { spaces?: SpaceApi[]; next_page_token?: string }

const SEM_PERMISSAO = /permission|not authorized|insufficient|does not have|USE CATALOG|USE SCHEMA|SELECT|403/i;

/** Every room the person can see: Genie spaces list with page tokens (100 per page, 50 pages at most). */
async function listarSalas(req: Request): Promise<{ salas: SpaceApi[]; erro: string | null }> {
  let token: string;
  try { token = tokenDe(req); } catch (e) { return { salas: [], erro: (e as ErroDados).message }; }
  const salas: SpaceApi[] = [];
  let pagina = '';
  try {
    for (let i = 0; i < 50; i++) {
      const r = await fetch(`${host()}/api/2.0/genie/spaces?page_size=100${pagina ? `&page_token=${encodeURIComponent(pagina)}` : ''}`,
        { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
      if (r.status === 401 || r.status === 403) return { salas, erro: 'Sem permissão para listar as salas Genie com o seu login. Confira se o app tem o escopo genie.' };
      if (!r.ok) { console.error('[salas] lista', r.status, (await r.text()).slice(0, 300)); return { salas, erro: `A lista de salas Genie não respondeu (${r.status}). Tente de novo.` }; }
      const j = (await r.json()) as ListaApi;
      salas.push(...(j.spaces ?? []));
      if (!j.next_page_token) break;
      pagina = j.next_page_token;
    }
    return { salas, erro: null };
  } catch (e) {
    console.error('[salas] lista', (e as Error).message);
    return { salas, erro: 'Não foi possível listar as salas Genie agora. Tente de novo.' };
  }
}

const TTL_USO = 15 * 60_000;
/** Usage per reading day, cached 15 minutes: the audit scan is the heavy part of this tab. */
const cacheUso = new Map<string, { em: number; v: Promise<{ uso: Map<string, UsoSala>; erro: string | null; semLinhas: boolean }> }>();
function usoDasSalas(hoje: string) {
  const c = cacheUso.get(hoje);
  if (c && Date.now() - c.em < TTL_USO) return c.v;
  const v = lerUsoDasSalas(hoje);
  cacheUso.set(hoje, { em: Date.now(), v });
  v.then((r) => { if (r.erro) cacheUso.delete(hoje); }).catch(() => cacheUso.delete(hoje));
  return v;
}

/** Use of each room in the last 90 days (questions and distinct people, 30 and 90 days) from the filtered audit view. */
async function lerUsoDasSalas(hoje: string): Promise<{ uso: Map<string, UsoSala>; erro: string | null; semLinhas: boolean }> {
  const ws = filtroWorkspaces();
  try {
    const v = await sysAudit();
    const linhas = await sqlSp(`SELECT genie_space_id AS sala, CAST(MAX(event_date) AS STRING) AS ultimo,
        COUNT(*) FILTER (WHERE event_date >= date_sub(CAST(:hoje AS DATE), 30)) AS n30,
        COUNT(DISTINCT lower(user_identity.email)) FILTER (WHERE event_date >= date_sub(CAST(:hoje AS DATE), 30)) AS p30,
        COUNT(*) AS n90, COUNT(DISTINCT lower(user_identity.email)) AS p90
      FROM ${v}
      WHERE event_date >= date_sub(CAST(:hoje AS DATE), 90) AND genie_space_id IS NOT NULL AND user_identity.email LIKE '%@%'${ws}
      GROUP BY genie_space_id`, [{ name: 'hoje', value: hoje }]);
    const uso = new Map<string, UsoSala>();
    for (const r of linhas) {
      uso.set(String(r[0]), { ultimoUso: r[1] ?? null, perguntas30: Number(r[2] ?? 0), pessoas30: Number(r[3] ?? 0), perguntas90: Number(r[4] ?? 0), pessoas90: Number(r[5] ?? 0) });
    }
    return { uso, erro: null, semLinhas: linhas.length === 0 };
  } catch (e) {
    const msg = (e as Error).message;
    console.warn('[salas] uso:', msg.slice(0, 300));
    if (/genie_space_id|UNRESOLVED_COLUMN|cannot be resolved|not found/i.test(msg)) {
      return { uso: new Map(), erro: 'A view sys_genie_audit ainda não tem a coluna genie_space_id: rode de novo o install.sh da instalação para criar a view atualizada (docs/02).', semLinhas: false };
    }
    if (msg === 'nao_configurado') return { uso: new Map(), erro: 'O app não tem warehouse configurado.', semLinhas: false };
    return { uso: new Map(), erro: SEM_PERMISSAO.test(msg) ? 'Sem permissão para ler o uso das salas (view sys_genie_audit). Veja docs/02.' : 'Não foi possível ler o uso das salas agora.', semLinhas: false };
  }
}

const ORDEM: Record<ClassificacaoSala, number> = { candidata_arquivar: 0, revisar: 1, sem_dados: 2, manter: 3 };

export async function inventarioSalas(req: Request, hoje: string) {
  const lista = await listarSalas(req);
  const leitura = await usoDasSalas(hoje);
  // Rooms exist but the audit came back with no question at all in a room: the read is broken, not the rooms unused.
  const semLeitura = leitura.semLinhas && lista.salas.length > 0;
  const erroUso = leitura.erro ?? (semLeitura ? 'Uso indisponível: a auditoria não trouxe nenhuma pergunta com sala. Confira a view sys_genie_audit (docs/02) antes de arquivar qualquer sala.' : null);
  const { uso } = leitura;
  const salas = lista.salas.filter((s) => s.space_id).map((s) => {
    const titulo = s.title ?? '';
    const u = erroUso ? null : (uso.get(s.space_id!) ?? { ultimoUso: null, perguntas30: 0, pessoas30: 0, perguntas90: 0, pessoas90: 0 });
    const c = classificarSala(titulo, u, hoje);
    return { id: s.space_id!, titulo, descricao: s.description ?? '', warehouse: s.warehouse_id ?? '', ...(u ?? { ultimoUso: null, perguntas30: 0, pessoas30: 0, perguntas90: 0, pessoas90: 0 }),
      classificacao: c.classificacao, motivo: c.motivo };
  }).sort((a, b) => ORDEM[a.classificacao] - ORDEM[b.classificacao] || a.titulo.localeCompare(b.titulo));
  const conta = (k: ClassificacaoSala) => salas.filter((s) => s.classificacao === k).length;
  return { hoje, erroLista: lista.erro, erroUso, total: salas.length, manter: conta('manter'), revisar: conta('revisar'), candidatas: conta('candidata_arquivar'), semDados: conta('sem_dados'), salas };
}

export function rotasSalas(app: Application, { guard, wrap, hoje }: Ctx): void {
  app.get('/api/admin/salas-genie', wrap(async (req, res) => {
    if (!guard(req, res)) return;
    res.json(await inventarioSalas(req, hoje()));
  }));

  app.get('/api/admin/salas-genie.csv', wrap(async (req, res) => {
    if (!guard(req, res)) return;
    const d = await inventarioSalas(req, hoje());
    const cel = celCsv;
    const cab = ['titulo', 'space_id', 'warehouse_id', 'classificacao', 'motivo', 'ultimo_uso', 'perguntas_30_dias', 'pessoas_30_dias', 'perguntas_90_dias', 'pessoas_90_dias'];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="salas-genie-${d.hoje}.csv"`);
    res.send('﻿' + [cab.join(';'), ...d.salas.map((s) => [s.titulo, s.id, s.warehouse, s.classificacao, s.motivo, s.ultimoUso ?? '', s.perguntas30, s.pessoas30, s.perguntas90, s.pessoas90].map(cel).join(';'))].join('\r\n'));
  }));
}
