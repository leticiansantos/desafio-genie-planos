import express, { type NextFunction, type Request, type Response } from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rotasJornada } from './jornada';

// No system tables in the tests: the journey falls back to the questions asked in the app.
vi.mock('./perguntasGenieOne', () => ({ perguntasGenieOne: () => Promise.resolve(null) }));

// The real fetch, for the calls to the test server: the Genie calls are stubbed per test.
const local = globalThis.fetch;
type Q = (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
let fechar: (() => void) | null = null;
afterEach(() => { fechar?.(); fechar = null; vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

/** The journey routes with a fake database: `registrado` says whether the person finished the sign-up. */
function subirJornada(registrado: boolean, extra: Record<string, unknown> = {}, linhas: (sql: string) => Record<string, unknown>[] | undefined = () => undefined) {
  const escritas: string[] = [];
  const q: Q = (sql, params) => {
    if (/SELECT 1 FROM \S+\.participante WHERE email = \$1 AND registrado_em IS NOT NULL/.test(sql)) return Promise.resolve({ rows: registrado ? [{ '?column?': 1 }] : [] });
    if (/^\s*(INSERT|UPDATE)/.test(sql)) escritas.push(sql + JSON.stringify(params ?? []));
    return Promise.resolve({ rows: linhas(sql) ?? [] });
  };
  const app = express();
  app.use(express.json());
  const wrap = (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };
  rotasJornada(app, { q, S: 'desafio', userOf: () => 'ana@arcelormittal.com.br', hoje: () => '2026-12-11', hojeVale: () => '2026-12-11', isEmbaixador: () => false, wrap, idiomaDe: () => 'pt', ...extra } as unknown as Parameters<typeof rotasJornada>[1]);
  const srv = app.listen(0);
  fechar = () => srv.close();
  const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  const post = (rota: string, corpo: unknown) => local(url + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-access-token': 'tok' }, body: JSON.stringify(corpo) });
  const get = (rota: string) => local(url + rota);
  return { post, get, escritas };
}

const INSCRICAO = { tema: 'Custo de estoque', casoId: null, fonte: 'genie_one', problema: 'Estoque parado', camiseta: 'M', unidade: 'Tubarão' };

describe('sem cadastro, nada da jornada é gravado', () => {
  it('recusa a inscrição no pitch sem cadastro (409) e não grava', async () => {
    const s = subirJornada(false);
    const r = await s.post('/api/jornada/inscricao', INSCRICAO);
    expect(r.status).toBe(409);
    expect(((await r.json()) as { error: string }).error).toBe('Faça o cadastro no início do app (nome e área) antes de continuar.');
    expect(s.escritas).toHaveLength(0);
  });
  it('checks the sign-up before the body: an invalid body without sign-up is 409, not 400', async () => {
    const s = subirJornada(false);
    expect((await s.post('/api/jornada/inscricao', {})).status).toBe(409);
    expect((await s.post('/api/jornada/workshop', { workshop: 'nao-existe' })).status).toBe(409);
    expect((await s.post('/api/jornada/tenho-dados', { resposta: 'x' })).status).toBe(409);
  });
  it('recusa o workshop sem cadastro (409)', async () => {
    const s = subirJornada(false);
    expect((await s.post('/api/jornada/workshop', { workshop: 'nenhum' })).status).toBe(409);
    expect(s.escritas).toHaveLength(0);
  });
  it('recusa "tenho dados" sem cadastro (409), em vez de perder a resposta', async () => {
    const s = subirJornada(false);
    expect((await s.post('/api/jornada/tenho-dados', { resposta: true })).status).toBe(409);
    expect(s.escritas).toHaveLength(0);
  });
  it('com cadastro, grava o "tenho dados" e o workshop', async () => {
    const s = subirJornada(true);
    expect((await s.post('/api/jornada/tenho-dados', { resposta: true })).status).toBe(200);
    expect((await s.post('/api/jornada/workshop', { workshop: 'nenhum' })).status).toBe(200);
    expect(s.escritas.some((x) => x.includes('tenho_dados'))).toBe(true);
    expect(s.escritas.some((x) => x.includes('workshop'))).toBe(true);
  });
  it('com cadastro e corpo inválido, responde 400', async () => {
    const s = subirJornada(true);
    expect((await s.post('/api/jornada/inscricao', {})).status).toBe(400);
  });
});

describe('the pitch sign-up window uses the real date, not the simulated one', () => {
  it('an ambassador simulating a closed pitch can still sign up today', async () => {
    const s = subirJornada(true, { hoje: () => '2099-01-01', hojeVale: () => '2026-12-11' });
    expect((await s.post('/api/jornada/inscricao', INSCRICAO)).status).toBe(200);
    expect(s.escritas.some((x) => x.includes('inscricao_pitch'))).toBe(true);
  });
  it('simulating an open pitch after it closed does not let anyone sign up', async () => {
    const s = subirJornada(true, { hoje: () => '2026-12-11', hojeVale: () => '2099-01-01' });
    expect((await s.post('/api/jornada/inscricao', INSCRICAO)).status).toBe(400);
    expect(s.escritas).toHaveLength(0);
  });
});

describe('andamento da jornada para os embaixadores', () => {
  it('lists people without sign-up and the questions per month (app fallback without system tables)', async () => {
    const linhas = (sql: string) => {
      if (/FROM \S+\.participante WHERE registrado_em IS NOT NULL/.test(sql)) return [{ email: 'ana@arcelormittal.com.br', nome: 'Ana', area: 'Jurídico', tenho_dados: null }];
      if (/e\.tipo = 'acesso'/.test(sql)) return [
        { email: 'caio@arcelormittal.com.br', primeiro: new Date('2026-12-01T12:00:00Z'), ultimo: new Date('2026-12-03T12:00:00Z'), dias: '2' },
        { email: 'emb@arcelormittal.com.br', primeiro: new Date('2026-12-01T12:00:00Z'), ultimo: new Date('2026-12-01T12:00:00Z'), dias: '1' },
      ];
      if (/to_char\(criado_em AT TIME ZONE 'America\/Sao_Paulo'/.test(sql)) return [
        { email: 'ana@arcelormittal.com.br', mes: '2026-12', g1: '2', n: '3' },
        { email: 'caio@arcelormittal.com.br', mes: '2027-01', g1: '1', n: '1' },
      ];
      return undefined;
    };
    const s = subirJornada(true, { userOf: () => 'emb@arcelormittal.com.br', isEmbaixador: (e: string) => e === 'emb@arcelormittal.com.br' }, linhas);
    const r = await s.get('/api/jornada/andamento');
    expect(r.status).toBe(200);
    const b = (await r.json()) as Record<string, unknown> & { pessoas: { email: string; g1Meses: number[]; appMeses: number[] }[] };
    expect(b.genieOneMeses).toEqual(['2026-12', '2027-01']);
    expect(b.genieOneFonte).toBe('app');
    expect(b.pessoas[0]).toMatchObject({ email: 'ana@arcelormittal.com.br', g1Meses: [2, 0], appMeses: [3, 0] });
    expect(b.semCadastro).toEqual([{ email: 'caio@arcelormittal.com.br', primeiroAcesso: '2026-12-01T12:00:00.000Z', ultimoAcesso: '2026-12-03T12:00:00.000Z', dias: 2, g1Meses: [0, 1] }]);
    expect(b.soGenieOne).toEqual([]);
  });
});

describe('pergunta ao agente geral só conta conferida no Genie', () => {
  const CORPO = { conversationId: 'conv-1', messageId: 'msg-1', pergunta: 'texto do corpo', resposta: 'r' };
  const genie = (status: number, body: unknown) => {
    vi.stubEnv('GENIE_GERAL_SPACE_ID', 'geral-1');
    vi.stubEnv('DATABRICKS_HOST', 'https://example.cloud.databricks.com');
    const f = vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })));
    vi.stubGlobal('fetch', f);
    return f;
  };
  it('refuses a message that is not in the person\'s conversation (403) and writes nothing', async () => {
    genie(404, { error_code: 'NOT_FOUND' });
    const s = subirJornada(true);
    expect((await s.post('/api/jornada/pergunta-geral', CORPO)).status).toBe(403);
    expect(s.escritas).toHaveLength(0);
  });
  it('requires both ids in the Genie format (400)', async () => {
    const f = genie(200, { status: 'COMPLETED' });
    const s = subirJornada(true);
    expect((await s.post('/api/jornada/pergunta-geral', { ...CORPO, conversationId: undefined })).status).toBe(400);
    expect((await s.post('/api/jornada/pergunta-geral', { ...CORPO, messageId: 'a/b' })).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });
  it('records a COMPLETED answer with the question from the Genie, in the general space', async () => {
    const f = genie(200, { status: 'COMPLETED', content: 'Qual a produção de aço?' });
    const s = subirJornada(true);
    expect((await s.post('/api/jornada/pergunta-geral', CORPO)).status).toBe(200);
    expect((f.mock.calls[0] as unknown as [string])[0]).toContain('/genie/spaces/geral-1/conversations/conv-1/messages/msg-1');
    expect(s.escritas.some((x) => x.includes('dados_resposta') && x.includes('Qual a produção de aço?') && !x.includes('texto do corpo'))).toBe(true);
  });
});
