import { describe, expect, it } from 'vitest';
import type { Application, Request, Response } from 'express';

process.env.GENIE_GERAL_SPACE_ID = 'agente-1';
process.env.DATABRICKS_HOST = 'https://example.cloud.databricks.com';
delete process.env.DATABRICKS_TOKEN; // tokenDe falls back to it outside production
const { rotasAgente } = await import('./agente');

type Handler = (req: Request, res: Response) => void;
function montar(reservar: (email: string) => Promise<boolean>) {
  const rotas = new Map<string, Handler>();
  const app = { post: (p: string, h: Handler) => { rotas.set(p, h); } } as unknown as Application;
  rotasAgente(app, { q: () => Promise.resolve({ rows: [] }), S: 's', userOf: () => 'ana@arcelormittal.com.br', reservar });
  return rotas;
}
function resposta() {
  let fim: () => void = () => {};
  const r = { statusCode: 0, corpo: undefined as unknown, headersSent: false, enviada: new Promise<void>((ok) => { fim = ok; }) };
  const res = {
    status: (c: number) => { r.statusCode = c; return res; },
    json: (b: unknown) => { r.corpo = b; r.headersSent = true; fim(); return res; },
    end: () => { fim(); },
    on: () => res,
    get headersSent() { return r.headersSent; },
  };
  return { r, res: res as unknown as Response };
}

describe('/api/agente/perguntar', () => {
  it('answers 503 when the daily allowance cannot be read (no hanging request)', async () => {
    const rotas = montar(() => Promise.reject(new Error('Lakebase fora')));
    const { r, res } = resposta();
    const req = { body: { pergunta: 'Quantos pedidos?' }, header: () => 'tok', headers: { 'x-forwarded-access-token': 'tok' } } as unknown as Request;
    rotas.get('/api/agente/perguntar')!(req, res);
    await r.enviada;
    expect(r.statusCode).toBe(503);
  });
});

describe('/api/agente/cancelar', () => {
  it('answers 401 without the person token', async () => {
    const rotas = montar(() => Promise.resolve(true));
    const { r, res } = resposta();
    const req = { body: { conversationId: 'c1', responseId: 'r1' }, header: () => undefined } as unknown as Request;
    rotas.get('/api/agente/cancelar')!(req, res);
    await r.enviada;
    expect(r.statusCode).toBe(401);
  });
});
