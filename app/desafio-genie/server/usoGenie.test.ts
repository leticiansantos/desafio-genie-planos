import { beforeEach, describe, expect, it, vi } from 'vitest';

// The statement API is reached through WorkspaceClient.apiClient.request; every call is scripted per test.
const request = vi.hoisted(() => vi.fn());
vi.mock('@databricks/sdk-experimental', () => ({ WorkspaceClient: class { apiClient = { request }; } }));

process.env.DATABRICKS_WAREHOUSE_ID = 'wh1';
process.env.UC_SCHEMA_SISTEMA = 'cat.sistema';
process.env.UC_SCHEMA = 'cat.app';

const mod = await import('./usoGenie');

const ok = { status: { state: 'SUCCEEDED' }, result: { data_array: [] } };
const falha = (message: string) => ({ status: { state: 'FAILED', error: { message } } });

beforeEach(() => { request.mockReset(); mod.limparCaches(); });

describe('tabelaSys', () => {
  it('does not cache a transient/permission probe failure: the next call probes again', async () => {
    request.mockResolvedValueOnce(falha('[INSUFFICIENT_PERMISSIONS] User does not have USE SCHEMA on cat.sistema'));
    await expect(mod.sysAudit()).rejects.toThrow(/INSUFFICIENT_PERMISSIONS/);
    request.mockResolvedValueOnce(ok);
    await expect(mod.sysAudit()).resolves.toBe('cat.sistema.sys_genie_audit');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('does not fall back on a NOT_FOUND that is not about the view (warehouse gone)', async () => {
    request.mockResolvedValue(falha('[NOT_FOUND] SQL warehouse abc123 does not exist'));
    await expect(mod.sysPrecos()).rejects.toThrow(/warehouse/);
  });

  it('falls back to the system table (cached) only when the views are really absent', async () => {
    request.mockResolvedValue(falha('[TABLE_OR_VIEW_NOT_FOUND] The table or view `cat`.`x`.`sys_query_metricas` cannot be found'));
    await expect(mod.sysQuery()).resolves.toBe('system.query.history');
    expect(request).toHaveBeenCalledTimes(2); // both schemas probed
    await expect(mod.sysQuery()).resolves.toBe('system.query.history');
    expect(request).toHaveBeenCalledTimes(2); // cached
  });

  it('looks for the views again 10 minutes after a NOT_FOUND (a late USE SCHEMA grant)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    try {
      request.mockResolvedValue(falha('[TABLE_OR_VIEW_NOT_FOUND] The table or view cannot be found'));
      await expect(mod.sysAudit()).resolves.toBe('system.access.audit');
      const n = request.mock.calls.length;
      vi.advanceTimersByTime(600_000);
      request.mockResolvedValue(ok);
      await expect(mod.sysAudit()).resolves.toBe('cat.sistema.sys_genie_audit');
      expect(request.mock.calls.length).toBeGreaterThan(n);
    } finally { vi.useRealTimers(); }
  });
});

describe('caches do not keep failures', () => {
  it('custoMedioMes recomputes after a failure', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    request.mockResolvedValueOnce(falha('boom'));
    await expect(mod.custoMedioMes('2026-12')).resolves.toBeNull();
    request.mockResolvedValue({ status: { state: 'SUCCEEDED' }, result: { data_array: [['a@x.com', '10', '5']] } });
    await expect(mod.custoMedioMes('2026-12')).resolves.toEqual({ usd: 2, consultas: 5 });
  });

  it('nomesWorkspace retries after a SCIM failure', async () => {
    request.mockRejectedValueOnce(new Error('403'));
    expect((await mod.nomesWorkspace()).size).toBe(0);
    request.mockResolvedValueOnce({ Resources: [{ userName: 'A@x.com', displayName: 'Ana' }], totalResults: 1 });
    expect((await mod.nomesWorkspace()).get('a@x.com')).toBe('Ana');
  });
});

describe('semPermissaoMsg', () => {
  it('ignores SQL errors that merely echo SELECT', () => {
    expect(mod.semPermissaoMsg('[PARSE_SYNTAX_ERROR] Syntax error at or near FROM. SELECT a, FROM t')).toBe(false);
    expect(mod.semPermissaoMsg('[UNRESOLVED_COLUMN] cannot resolve x. SELECT x FROM t')).toBe(false);
  });
  it('recognizes permission errors', () => {
    expect(mod.semPermissaoMsg('User does not have SELECT on table system.billing.usage')).toBe(true);
    expect(mod.semPermissaoMsg('[INSUFFICIENT_PERMISSIONS] Insufficient privileges')).toBe(true);
    expect(mod.semPermissaoMsg('PERMISSION_DENIED: nope')).toBe(true);
  });
});
