import { describe, expect, it, vi } from 'vitest';
import { apagarTabela, erroSqlDe, ident, nomeTabela, separador, volumeDe } from './planilha';
import { ErroDados, sqlPessoa } from './genieOne';

vi.mock('./genieOne', async (orig) => ({ ...(await orig<typeof import('./genieOne')>()), sqlPessoa: vi.fn() }));

describe('planilha', () => {
  it('builds a safe table name from the user and the file', () => {
    expect(nomeTabela('joão.silva@empresa.com', 'Custos de Frete 2026 (v2).xlsx')).toMatch(/^joao_silva_[0-9a-f]{5}_custos_de_frete_2026_v2$/);
    expect(nomeTabela('joao.silva@empresa.com', 'a.xlsx')).not.toBe(nomeTabela('joao.silva@outra.com', 'a.xlsx'));
    expect(nomeTabela('a@b.c', "x'; DROP TABLE y;--.csv")).toMatch(/^[a-z][a-z0-9_]*$/);
    expect(ident('2026 relatório', 30)).toBe('p_2026_relatorio');
  });
  it('gives each person a private volume name', () => {
    expect(volumeDe('joão.silva@empresa.com')).toMatch(/^u_joao_silva_[0-9a-f]{5}$/);
    expect(volumeDe('joao.silva@empresa.com')).not.toBe(volumeDe('joao.silva@outra.com'));
    expect(volumeDe('ext.ana-souza@empresa.com')).toMatch(/^u_[a-z0-9_]+$/);
  });
  it('detects the CSV separator from the header', () => {
    expect(separador('mes;unidade;custo')).toBe(';');
    expect(separador('mes,unidade,custo')).toBe(',');
    expect(separador('mes\tunidade')).toBe('\t');
  });
});

import { nomeBloco, partesLinha } from './planilha';
import { lerSugestoes } from './sugestoes';
describe('nomes e sugestões', () => {
  it('short block names, long files with a hash, old rows split', () => {
    expect(nomeBloco('1. PARÂMETROS DE SIMULAÇÃO (EDITÁVEIS)')).toBe('parametros_de_simulacao');
    const a = nomeTabela('a@b.c', 'Calculadora_TCO_Ingestao_SAP_v1.xlsx'); const b = nomeTabela('a@b.c', 'Calculadora_TCO_Ingestao_SAP_v2.xlsx');
    expect(a).not.toBe(b); expect(a.length).toBeLessThanOrEqual(32);
    expect(partesLinha('Calc.xlsx · Aba · Título', null)).toEqual({ arquivo: 'Calc.xlsx', parte: 'Aba · Título' });
  });
  it('reads the 3 follow-ups from JSON or lines', () => {
    expect(lerSugestoes('```json\n["Qual o custo por tabela?", "Como fica com 50 tabelas?", "E em reais?", "Mais uma?"]\n```')).toHaveLength(3);
    expect(lerSugestoes('1. Qual a maior economia?\n2) Quando o BDC compensa?')).toEqual(['Qual a maior economia?', 'Quando o BDC compensa?']);
  });
});

describe('erroSqlDe', () => {
  const erro = erroSqlDe('main.planilhas');
  const pega = (e: unknown) => { try { erro(e); } catch (x) { return x as ErroDados; } throw new Error('did not throw'); };
  it('lets an ErroDados from sqlPessoa through with its own status', () => {
    const e = pega(new ErroDados(403, 'Sem permissão para usar o warehouse.'));
    expect(e.status).toBe(403); expect(e.message).toBe('Sem permissão para usar o warehouse.');
    expect(pega(new ErroDados(502, 'Falhou')).status).toBe(502);
    expect(pega(new ErroDados(503, 'Indisponível')).status).toBe(503);
  });
  it('maps raw permission errors to 403 and anything else to 400', () => {
    expect(pega(new Error('PERMISSION_DENIED: User does not have CREATE TABLE')).status).toBe(403);
    const g = pega(new Error('garbage'));
    expect(g.status).toBe(400); expect(g.message).toContain('Detalhe: garbage');
  });
});

describe('apagarTabela', () => {
  const sql = vi.mocked(sqlPessoa);
  it('returns true when the DROP succeeds', async () => {
    sql.mockReset(); sql.mockResolvedValue([]);
    expect(await apagarTabela('tok', 'main.planilhas.t1', 'main.planilhas')).toBe(true);
    expect(sql.mock.calls[0][1]).toBe('DROP TABLE IF EXISTS `main`.`planilhas`.`t1`');
  });
  it('returns false (does not throw) when the DROP fails, so the app keeps the record', async () => {
    sql.mockReset(); sql.mockRejectedValue(new ErroDados(403, 'Sem permissão'));
    expect(await apagarTabela('tok', 'main.planilhas.t1', 'main.planilhas')).toBe(false);
  });
  it('lets the record of a table from a former area go without dropping it (no endless 502)', async () => {
    sql.mockReset();
    expect(await apagarTabela('tok', 'main.outro.t1', 'main.planilhas')).toBe(true);
    expect(sql).not.toHaveBeenCalled();
  });
});
