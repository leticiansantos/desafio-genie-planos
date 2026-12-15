import type { Application, Request, Response } from 'express';
import { z } from 'zod';
import { celCsv } from '../shared/csv';
import { agregarAreas, ganhoEmReais, razaoGanhoCusto, statusGanho, type CasoGanho } from '../shared/ganhos';
import { custoPorPessoa } from './usoGenie';
import { ResumoPitch } from './pitch';

/**
 * Ganhos tab (ambassadors): the gain of each Genie Pitch case. The estimate comes from the latest evaluated pitch; when an
 * ambassador validates it, the value and unit at that moment are stored, and the case shows that validated value. The
 * warehouse cost of the area in the month is the same read as the Perfis tab (cached 15 minutes).
 */
interface Ctx {
  q: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
  S: string;
  guard: (req: Request, res: Response) => boolean;
  wrap: (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response) => Promise<void>;
  /** Today (Brasília, YYYY-MM-DD): the month is the first seven characters. */
  hoje: () => string;
  /** Company settings: exchange rate (R$ per US$) and the value of the hour (R$). */
  marca: () => Promise<{ cambio: number; valorHora: number | null }>;
  userOf: (req: Request) => string;
}

const txt = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : '');
const data = (v: unknown): string | null => (v instanceof Date ? v.toISOString() : v ? txt(v) : null);
const num = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number(v));
const TTL_CUSTO = 15 * 60_000;

/** Monthly warehouse cost per area (R$), cached for 15 minutes per month: the query scans the query history. */
const cacheCusto = new Map<string, { em: number; v: Promise<{ custoArea: Map<string, number>; custoErro: string | null }> }>();
function custoDasAreas(mes: string, cambio: number, areaDe: Map<string, string>): Promise<{ custoArea: Map<string, number>; custoErro: string | null }> {
  const c = cacheCusto.get(mes);
  if (c && Date.now() - c.em < TTL_CUSTO) return c.v;
  const v = (async () => {
    const custoArea = new Map<string, number>();
    try {
      for (const [email, c2] of await custoPorPessoa(mes)) {
        const a = areaDe.get(email) ?? 'Sem área';
        custoArea.set(a, (custoArea.get(a) ?? 0) + c2.usd * cambio);
      }
      return { custoArea, custoErro: null };
    } catch (e) {
      const msg = (e as Error).message;
      console.warn('[ganhos] custo:', msg.slice(0, 300));
      return { custoArea, custoErro: /permission|not authorized|insufficient|does not have|USE CATALOG|USE SCHEMA|SELECT/i.test(msg) ? 'permissao' : 'falha' };
    }
  })();
  cacheCusto.set(mes, { em: Date.now(), v });
  v.then((r) => { if (r.custoErro) cacheCusto.delete(mes); }).catch(() => cacheCusto.delete(mes));
  return v;
}

export function rotasGanhos(app: Application, { q, S, guard, wrap, hoje, marca, userOf }: Ctx): void {
  async function montar() {
    const dia = hoje();
    const mes = dia.slice(0, 7);
    const [{ cambio, valorHora }, linhas, pessoas] = await Promise.all([
      marca(),
      // The table exists in installs of the "Seus dados" journey only: other installs have no sign-ups, so no cases.
      q(`SELECT i.email, i.tema, i.ganho_indicador, i.ganho_unidade, i.ganho_linha_base, i.ganho_meta, i.ganho_validador, i.ganho_validado_em, i.ganho_validado_por,
          i.ganho_validado_valor, i.ganho_validado_unidade, pa.nome, COALESCE(pa.area, '') AS area,
          (SELECT p.resumo FROM ${S}.pitch p WHERE p.email = i.email AND p.modo = 'avaliacao' AND p.status = 'avaliado' AND p.resumo IS NOT NULL
            ORDER BY p.concluido_em DESC LIMIT 1) AS resumo
        FROM ${S}.inscricao_pitch i LEFT JOIN ${S}.participante pa USING (email) ORDER BY i.criado_em`).catch(() => ({ rows: [] as Record<string, unknown>[] })),
      q(`SELECT lower(email) AS email, COALESCE(area, '') AS area FROM ${S}.participante`),
    ]);
    const areaDe = new Map(pessoas.rows.map((r) => [txt(r.email), txt(r.area) || 'Sem área']));
    const { custoArea, custoErro } = await custoDasAreas(mes, cambio, areaDe);
    const casos = linhas.rows.map((r) => {
      const parsed = ResumoPitch.safeParse(r.resumo ?? {});
      const ge = parsed.success ? parsed.data.ganho_estimado : null;
      const validadoEm = data(r.ganho_validado_em);
      // A validated case shows the value confirmed at validation; a later estimate does not change it.
      const validado = validadoEm !== null && r.ganho_validado_valor != null;
      const valor = validado ? num(r.ganho_validado_valor) : (ge?.valor ?? null);
      const unidade = validado ? txt(r.ganho_validado_unidade) : (ge?.unidade ?? '');
      const ganhoReais = ganhoEmReais(valor, unidade, valorHora);
      return {
        email: txt(r.email), nome: txt(r.nome) || txt(r.email), area: txt(r.area) || 'Sem área', tema: txt(r.tema),
        indicador: txt(r.ganho_indicador), unidade: txt(r.ganho_unidade), linhaBase: num(r.ganho_linha_base), meta: num(r.ganho_meta),
        validador: txt(r.ganho_validador), ganhoValor: valor, ganhoUnidade: unidade, ganhoBase: ge?.base ?? '',
        estimativaValor: ge?.valor ?? null, ganhoReais, status: statusGanho(ge?.valor !== null && ge?.valor !== undefined, validado ? validadoEm : null),
        validadoEm: validado ? validadoEm : null, validadoPor: r.ganho_validado_por ? txt(r.ganho_validado_por) : null,
      };
    });
    const base: CasoGanho[] = casos.map((c) => ({ area: c.area, ganhoReais: c.ganhoReais, validado: c.status === 'validado', comLinhaBase: c.linhaBase !== null }));
    const areas = agregarAreas(base).map((a) => {
      const custoReais = custoErro ? null : (custoArea.get(a.area) ?? null);
      return { ...a, custoReais, razao: razaoGanhoCusto(a.estimadoReais, custoReais) };
    });
    const total = areas.reduce((t, a) => ({
      casos: t.casos + a.casos, comLinhaBase: t.comLinhaBase + a.comLinhaBase, validados: t.validados + a.validados,
      estimadoReais: t.estimadoReais + a.estimadoReais, validadoReais: t.validadoReais + a.validadoReais,
    }), { casos: 0, comLinhaBase: 0, validados: 0, estimadoReais: 0, validadoReais: 0 });
    // The custo of the month counts from day 1 to today: partial while the 28th has not come (the official count closes on the 28th).
    const mesParcial = Number(dia.slice(8, 10)) < 28;
    return { mes, mesParcial, cambio, valorHora, custoErro, casos, areas, total };
  }

  app.get('/api/admin/ganhos', wrap(async (req, res) => {
    if (!guard(req, res)) return;
    res.json(await montar());
  }));

  app.get('/api/admin/ganhos.csv', wrap(async (req, res) => {
    if (!guard(req, res)) return;
    const d = await montar();
    const cel = celCsv;
    const cab = ['nome', 'email', 'area', 'tema', 'indicador', 'unidade_medida', 'linha_base', 'meta', 'ganho_estimado', 'unidade_ganho', 'base_do_ganho',
      'ganho_reais_mes', 'status', 'validador', 'validado_em', 'validado_por'];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ganhos-genie-pitch-${d.mes}.csv"`);
    res.send('﻿' + [cab.join(';'), ...d.casos.map((c) => [c.nome, c.email, c.area, c.tema, c.indicador, c.unidade, c.linhaBase, c.meta, c.ganhoValor, c.ganhoUnidade,
      c.ganhoBase, c.ganhoReais === null ? '' : Math.round(c.ganhoReais), c.status, c.validador, c.validadoEm, c.validadoPor].map(cel).join(';'))].join('\r\n'));
  }));

  // An ambassador validates the current estimate (or takes the mark back). The value and unit are stored with the mark, and
  // the name of who validated comes from the signed-in user; without it in production the request is refused.
  app.post('/api/admin/ganhos/:email/validacao', wrap(async (req, res) => {
    if (!guard(req, res)) return;
    const b = z.object({ validado: z.boolean() }).safeParse(req.body);
    if (!b.success) { res.status(400).json({ error: 'Informe validado: true ou false' }); return; }
    const quem = txt(req.header('x-forwarded-email') ?? req.header('x-forwarded-user')).trim() || (process.env.NODE_ENV === 'production' ? '' : userOf(req));
    if (!quem) { res.status(401).json({ error: 'Sessão sem usuário identificado' }); return; }
    const email = String(req.params.email).toLowerCase();
    if (!b.data.validado) {
      const r = await q(`UPDATE ${S}.inscricao_pitch SET ganho_validado_em = NULL, ganho_validado_por = NULL, ganho_validado_valor = NULL, ganho_validado_unidade = NULL
        WHERE email = $1 RETURNING email`, [email]);
      if (!r.rows.length) { res.status(404).json({ error: 'Inscrição não encontrada' }); return; }
      res.json({ ok: true }); return;
    }
    // The estimate being validated: the latest evaluated pitch with a summary.
    const est = (await q(`SELECT p.resumo FROM ${S}.pitch p WHERE p.email = $1 AND p.modo = 'avaliacao' AND p.status = 'avaliado' AND p.resumo IS NOT NULL
      ORDER BY p.concluido_em DESC LIMIT 1`, [email])).rows[0];
    const parsed = est ? ResumoPitch.safeParse(est.resumo) : null;
    const ge = parsed?.success ? parsed.data.ganho_estimado : null;
    if (!ge || ge.valor === null) { res.status(400).json({ error: 'Sem estimativa de ganho para validar ainda' }); return; }
    const r = await q(`UPDATE ${S}.inscricao_pitch SET ganho_validado_em = NOW(), ganho_validado_por = $2, ganho_validado_valor = $3, ganho_validado_unidade = $4
      WHERE email = $1 RETURNING email`, [email, quem, ge.valor, ge.unidade]);
    if (!r.rows.length) { res.status(404).json({ error: 'Inscrição não encontrada' }); return; }
    res.json({ ok: true });
  }));
}
