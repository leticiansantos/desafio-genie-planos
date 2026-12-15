import { beforeEach, describe, expect, it, vi } from 'vitest';

const sqlSp = vi.fn<(statement: string, parameters?: { name: string; value: string }[]) => Promise<(string | null)[][]>>();
vi.mock('./usoGenie', () => ({ sqlSp: (st: string, pa?: { name: string; value: string }[]) => sqlSp(st, pa), sysAudit: () => Promise.resolve('cat.sistema.sys_genie_audit'), filtroWorkspaces: () => '' }));
const { perguntasGenieOne, limparCachePerguntas } = await import('./perguntasGenieOne');

beforeEach(() => { sqlSp.mockReset(); limparCachePerguntas(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });

describe('perguntas ao Genie One por mês (tabelas de sistema)', () => {
  it('counts per person and month, only for the asked months, with parameters', async () => {
    sqlSp.mockResolvedValue([['ana@arcelormittal.com.br', '2026-12', '3'], ['ana@arcelormittal.com.br', '2027-01', '2'], ['bia@arcelormittal.com.br', '2026-11', '9']]);
    const m = await perguntasGenieOne(['2026-12', '2027-01']);
    expect(m?.get('ana@arcelormittal.com.br')).toEqual({ '2026-12': 3, '2027-01': 2 });
    expect(m?.has('bia@arcelormittal.com.br')).toBe(false);
    const [sql, params] = sqlSp.mock.calls[0] as [string, { name: string; value: string }[]];
    expect(sql).toContain("action_name = 'createGenieChatResponse'");
    expect(sql).toContain('response.status_code = 200');
    expect(sql).toContain('America/Sao_Paulo');
    expect(params).toEqual([{ name: 'ini', value: '2026-12-01' }, { name: 'fim', value: '2027-01-01' }]);
  });
  it('caches a success for 10 minutes', async () => {
    sqlSp.mockResolvedValue([]);
    await perguntasGenieOne(['2026-12']);
    await perguntasGenieOne(['2026-12']);
    expect(sqlSp).toHaveBeenCalledTimes(1);
  });
  it('returns null when unreadable and does not cache the failure', async () => {
    sqlSp.mockRejectedValueOnce(new Error('INSUFFICIENT_PERMISSIONS'));
    expect(await perguntasGenieOne(['2026-12'])).toBeNull();
    sqlSp.mockResolvedValueOnce([['ana@arcelormittal.com.br', '2026-12', '1']]);
    expect((await perguntasGenieOne(['2026-12']))?.get('ana@arcelormittal.com.br')).toEqual({ '2026-12': 1 });
  });
  it('refuses malformed months without querying', async () => {
    expect(await perguntasGenieOne(['2026-12; DROP'])).toBeNull();
    expect(sqlSp).not.toHaveBeenCalled();
  });
});
