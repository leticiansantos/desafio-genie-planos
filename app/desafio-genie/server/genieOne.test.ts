import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErroDados, ferramenta, mesBrasilia, sqlPessoa } from './genieOne';

const json = (body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json', ...headers } });

describe('ferramenta: expired MCP session', () => {
  beforeEach(() => { process.env.DATABRICKS_HOST = 'https://example.cloud.databricks.com'; });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('re-initializes once when the gateway answers 404 to a cached session', async () => {
    const enviados: { method: string; sessao: string | null }[] = [];
    let ini = 0;
    let expirada = false;
    vi.stubGlobal('fetch', vi.fn((_u: string, init: RequestInit) => Promise.resolve((() => {
      const method = (JSON.parse(init.body as string) as { method: string }).method;
      const sessao = (init.headers as Record<string, string>)['Mcp-Session-Id'] ?? null;
      enviados.push({ method, sessao });
      if (method === 'initialize') return json({ result: {} }, { 'mcp-session-id': `s${++ini}` });
      if (method === 'notifications/initialized') return new Response('', { status: 202 });
      // tools/call: stateless first (server asks for a session), later the cached session expires.
      if (!sessao) return json({ error: { message: 'session required' } });
      if (expirada && sessao === 's1') return new Response('gone', { status: 404 });
      return json({ result: { structuredContent: { ok: sessao }, content: [{ type: 'text', text: 'ok' }] } });
    })())));
    expect((await ferramenta('tok', 'pessoa', 'x', {})).dados).toEqual({ ok: 's1' });
    expirada = true;
    const r = await ferramenta('tok', 'pessoa', 'x', {});
    expect(r.dados).toEqual({ ok: 's2' });
    expect(enviados.filter((e) => e.method === 'initialize')).toHaveLength(2);
  });
});

describe('mesBrasilia', () => {
  it('keeps the evening of the last day in its own month (UTC-3)', () => {
    expect(mesBrasilia(Date.parse('2026-12-01T01:30:00Z'))).toBe('2026-11');
    expect(mesBrasilia(Date.parse('2026-12-01T03:30:00Z'))).toBe('2026-12');
  });
});

describe('sqlPessoa', () => {
  beforeEach(() => { process.env.DATABRICKS_HOST = 'https://example.cloud.databricks.com'; process.env.DATABRICKS_WAREHOUSE_ID = 'wh'; });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('turns an HTML error page into the friendly 502', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('<html>Bad gateway</html>', { status: 502 }))));
    const e = await sqlPessoa('tok', 'SELECT 1', []).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErroDados);
    expect((e as ErroDados).status).toBe(502);
  });

  it('cancels the statement when the poll runs out of time', async () => {
    vi.useFakeTimers();
    const urls: string[] = [];
    vi.stubGlobal('fetch', vi.fn((u: string) => { urls.push(u); return Promise.resolve(json({ statement_id: 'st1', status: { state: 'RUNNING' } })); }));
    const p = sqlPessoa('tok', 'SELECT 1', []).catch((x: unknown) => x);
    await vi.advanceTimersByTimeAsync(95_000);
    const e = await p;
    expect((e as ErroDados).status).toBe(502);
    expect(urls.some((u) => u.endsWith('/api/2.0/sql/statements/st1/cancel'))).toBe(true);
  });
});
