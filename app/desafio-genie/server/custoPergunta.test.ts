import { beforeEach, describe, expect, it, vi } from 'vitest';

const sqlSp = vi.hoisted(() => vi.fn());
vi.mock('./usoGenie', () => ({
  sqlSp,
  sysPrecos: () => Promise.resolve('c.s_sistema.sys_billing_precos'),
  sysUso: () => Promise.resolve('c.s_sistema.sys_billing_uso'),
}));
vi.mock('@databricks/sdk-experimental', () => ({
  WorkspaceClient: class { config = { authenticate: () => Promise.resolve(), getHost: () => Promise.resolve(new URL('https://host.example')) }; },
}));

const { taxaWarehouse } = await import('./custoPergunta');
const fetchMock = vi.fn();
const json = (b: unknown) => ({ ok: true, json: () => Promise.resolve(b), text: () => Promise.resolve('') });

beforeEach(() => {
  sqlSp.mockReset(); fetchMock.mockReset();
  fetchMock.mockImplementation(() => Promise.resolve(json({ cluster_size: 'Small', enable_serverless_compute: true })));
  vi.stubGlobal('fetch', fetchMock);
});

describe('taxaWarehouse', () => {
  it('does not keep the reference price after a billing failure', async () => {
    sqlSp.mockRejectedValueOnce(new Error('PERMISSION_DENIED'));
    expect((await taxaWarehouse('wh-a')).fontePreco).toBe('referencia');
    sqlSp.mockResolvedValueOnce([['0.9']]);
    const t = await taxaWarehouse('wh-a');
    expect(t.fontePreco).toBe('lista');
    expect(t.usdDbu).toBe(0.9);
  });

  it('caches a successful lookup', async () => {
    sqlSp.mockResolvedValue([['0.9']]);
    await taxaWarehouse('wh-b'); await taxaWarehouse('wh-b');
    expect(sqlSp).toHaveBeenCalledTimes(1);
  });

  it('reads prices and usage through the minimal views, never the system tables', async () => {
    sqlSp.mockResolvedValue([['0.9']]);
    await taxaWarehouse('wh-d');
    const sql = String(sqlSp.mock.calls[0][0]);
    expect(sql).toContain('c.s_sistema.sys_billing_precos');
    expect(sql).toContain('c.s_sistema.sys_billing_uso');
    expect(sql).not.toContain('system.billing');
  });

  it('bounds the HTTP call with a timeout signal', async () => {
    sqlSp.mockResolvedValue([['0.9']]);
    await taxaWarehouse('wh-c');
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
});
