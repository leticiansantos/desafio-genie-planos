import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@databricks/sdk-experimental', () => ({
  WorkspaceClient: class { apiClient = { request }; },
}));

import { concorrenciaStt, statusHttp, transcrever } from './modelos';

/** A request the test settles by hand, like a Whisper still working after the timeout. */
function pendente() {
  let ok!: (v: unknown) => void; let falha!: (e: unknown) => void;
  const p = new Promise((a, b) => { ok = a; falha = b; });
  return { p, ok, falha };
}
const wav = Buffer.alloc(100);

describe('concorrenciaStt', () => {
  it('reads a positive integer from STT_CONCORRENCIA', () => {
    expect(concorrenciaStt({ STT_CONCORRENCIA: '4' })).toBe(4);
    expect(concorrenciaStt({ STT_CONCORRENCIA: ' 1 ' })).toBe(1);
  });
  it('falls back to 2 when empty or invalid', () => {
    for (const v of [undefined, '', '0', '-1', '1.5', 'abc', '2x']) expect(concorrenciaStt({ STT_CONCORRENCIA: v })).toBe(2);
  });
});

describe('fila de transcrição do Whisper', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv('DATABRICKS_SERVING_ENDPOINT_STT', 'whisper-test');
    vi.stubEnv('DATABRICKS_SERVING_ENDPOINT_STT_TIPO', 'whisper');
    vi.stubEnv('STT_CONCORRENCIA', '2');
    request.mockReset();
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

  it('keeps the slot until the HTTP request settles, while the caller gets the timeout on time', async () => {
    const pedidos = [pendente(), pendente(), pendente()];
    let i = 0;
    request.mockImplementation(() => pedidos[i++].p);

    const r1 = transcrever(wav).catch((e: Error) => e);
    const r2 = transcrever(wav).catch((e: Error) => e);
    const r3 = transcrever(wav).catch((e: Error) => e);
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenCalledTimes(2);

    // The first two time out: their callers get the error, but Whisper is still working on them.
    await vi.advanceTimersByTimeAsync(150_000);
    expect(((await r1) as Error).message).toMatch(/não respondeu em 150 s/);
    expect(((await r2) as Error).message).toMatch(/não respondeu em 150 s/);
    expect(request).toHaveBeenCalledTimes(2);

    // Only when a real request settles does the third chunk get its turn.
    pedidos[0].ok({ predictions: [{ text: 'tarde demais' }] });
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenCalledTimes(3);

    pedidos[2].ok({ predictions: [{ text: 'Com o Genie One eu pergunto o TMAC por semana.' }] });
    expect(await r3).toBe('Com o Genie One eu pergunto o TMAC por semana.');
    pedidos[1].ok({ predictions: [{ text: '' }] });
    await vi.advanceTimersByTimeAsync(0);
  });

  it('frees the slot of a connection that never settles, some time after the limit', async () => {
    vi.stubEnv('STT_CONCORRENCIA', '1');
    const travado = pendente(); const depois = pendente();
    let i = 0;
    request.mockImplementation(() => (i++ === 0 ? travado.p : depois.p));
    const r1 = transcrever(wav).catch((e: Error) => e);
    const r2 = transcrever(wav).catch((e: Error) => e);
    await vi.advanceTimersByTimeAsync(150_000);
    expect(((await r1) as Error).message).toMatch(/não respondeu/);
    expect(request).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(request).toHaveBeenCalledTimes(2);
    depois.ok({ predictions: [{ text: 'Com o Genie One eu pergunto o TMAC por semana.' }] });
    expect(await r2).toBe('Com o Genie One eu pergunto o TMAC por semana.');
  });
});

describe('statusHttp', () => {
  it('reads the status from the SDK error shapes', () => {
    expect(statusHttp(Object.assign(new Error('x'), { statusCode: 400 }))).toBe(400);
    expect(statusHttp(Object.assign(new Error('x'), { code: 503 }))).toBe(503);
    expect(statusHttp({ status: 429 })).toBe(429);
    expect(statusHttp({ httpStatusCode: 404 })).toBe(404);
  });
  it('gives null when there is no HTTP status', () => {
    expect(statusHttp(new Error('ECONNRESET'))).toBeNull();
    expect(statusHttp(Object.assign(new Error('x'), { code: 'ECONNRESET' }))).toBeNull();
    expect(statusHttp(null)).toBeNull();
  });
});

describe('nova tentativa do Whisper', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv('DATABRICKS_SERVING_ENDPOINT_STT', 'whisper-test');
    vi.stubEnv('DATABRICKS_SERVING_ENDPOINT_STT_TIPO', 'whisper');
    request.mockReset();
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it('does not retry an HTTP 4xx', async () => {
    request.mockRejectedValue(Object.assign(new Error('BAD_REQUEST'), { statusCode: 400 }));
    await expect(transcrever(wav)).rejects.toThrow('BAD_REQUEST');
    await vi.advanceTimersByTimeAsync(5000);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('retries a wake-up error once, after about 1.5 s', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    request.mockRejectedValueOnce(Object.assign(new Error('Service Unavailable'), { statusCode: 503 }))
      .mockResolvedValueOnce({ predictions: [{ text: 'Com o Genie One eu pergunto o TMAC.' }] });
    const r = transcrever(wav);
    await vi.advanceTimersByTimeAsync(1000);
    expect(request).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(600);
    expect(request).toHaveBeenCalledTimes(2);
    expect(await r).toBe('Com o Genie One eu pergunto o TMAC.');
  });

  it('warns when Whisper returns empty text, without logging the audio', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    request.mockResolvedValue({ predictions: [{ text: '' }] });
    expect(await transcrever(wav)).toBe('');
    expect(warn).toHaveBeenCalledWith('[pitch] transcrição vazia do Whisper');
  });
});
