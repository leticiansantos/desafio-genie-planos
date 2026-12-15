import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErroDados } from './genieOne';
import { validarMensagemGenie } from './genieMensagem';

const resposta = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const erro = async (p: Promise<unknown>) => { try { await p; } catch (e) { return e as ErroDados; } throw new Error('não lançou'); };

describe('validarMensagemGenie', () => {
  beforeEach(() => { process.env.DATABRICKS_HOST = 'https://example.cloud.databricks.com'; vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('credits a COMPLETED message with the Genie question and its statement ids', async () => {
    const f = vi.fn(() => Promise.resolve(resposta(200, { status: 'COMPLETED', content: ' Qual a produção de aço? ',
      attachments: [{ query: { statement_id: '01ef-aaaa-bbbb' } }, { text: { content: 'x' } }, { query: { statement_id: '01ef-aaaa-bbbb' } }] })));
    vi.stubGlobal('fetch', f);
    await expect(validarMensagemGenie('tok', 'sp/1', 'c 1', 'm1')).resolves.toEqual({ pergunta: 'Qual a produção de aço?', statementIds: ['01ef-aaaa-bbbb'] });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://example.cloud.databricks.com/api/2.0/genie/spaces/sp%2F1/conversations/c%201/messages/m1');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
  it('does not credit a message the person does not have (404 or 403 -> 403)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(resposta(404, { error_code: 'NOT_FOUND' }))));
    expect((await erro(validarMensagemGenie('tok', 'sp', 'c', 'inventado'))).status).toBe(403);
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(resposta(403, { error_code: 'PERMISSION_DENIED' }))));
    expect((await erro(validarMensagemGenie('tok', 'sp', 'c', 'alheia'))).status).toBe(403);
  });
  it('does not ask to try again when retrying cannot help (401 -> 401, 400 -> 403)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(resposta(401, { error_code: 'UNAUTHENTICATED' }))));
    expect((await erro(validarMensagemGenie('tok', 'sp', 'c', 'm'))).status).toBe(401);
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(resposta(400, { error_code: 'INVALID_PARAMETER_VALUE' }))));
    expect((await erro(validarMensagemGenie('tok', 'sp', 'c', 'm'))).status).toBe(403);
  });
  it('does not credit when the Genie cannot be reached (timeout, 429, 5xx -> 503)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new DOMException('The operation was aborted due to timeout', 'TimeoutError'))));
    expect((await erro(validarMensagemGenie('tok', 'sp', 'c', 'm'))).status).toBe(503);
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(resposta(429, {}))));
    expect((await erro(validarMensagemGenie('tok', 'sp', 'c', 'm'))).status).toBe(503);
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(resposta(502, {}))));
    expect((await erro(validarMensagemGenie('tok', 'sp', 'c', 'm'))).status).toBe(503);
  });
  it('answers 503 without calling the Genie when the space is not configured', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    expect((await erro(validarMensagemGenie('tok', '', 'c', 'm'))).status).toBe(503);
    expect(f).not.toHaveBeenCalled();
  });
  it('asks to try again when the message is not COMPLETED (409)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(resposta(200, { status: 'EXECUTING_QUERY', content: 'q' }))));
    expect((await erro(validarMensagemGenie('tok', 'sp', 'c', 'm'))).status).toBe(409);
  });
});
