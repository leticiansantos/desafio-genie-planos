import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ecoDoVocabulario, temModelo, transcrever } from './modelos';

describe('ecoDoVocabulario', () => {
  it('drops the vocabulary sentence returned on a silent chunk', () => {
    expect(ecoDoVocabulario('Falo do Genie One e do Genie Pitch da Databricks.')).toBe(true);
    expect(ecoDoVocabulario('hablo del genie one y del genie pitch de databricks')).toBe(true);
    expect(ecoDoVocabulario('Genie One')).toBe(true);
  });
  it('keeps real speech', () => {
    expect(ecoDoVocabulario('Com o Genie One eu pergunto qual o TMAC médio por semana em Laranjeiras.')).toBe(false);
    expect(ecoDoVocabulario('')).toBe(false);
  });
});

describe('transcrição pelo Unity Gateway', () => {
  const wav = Buffer.alloc(100);
  const resposta = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv('DATABRICKS_SERVING_ENDPOINT_STT_TIPO', 'gateway');
    vi.stubEnv('DATABRICKS_SERVING_ENDPOINT_STT', '');
    vi.stubEnv('STT_GATEWAY_MODELO', '');
    vi.stubEnv('DATABRICKS_HOST', 'example.cloud.databricks.com');
    vi.stubEnv('GENIE_ONE_WORKSPACE_ID', '1234');
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('counts as configured without a serving endpoint', () => {
    expect(temModelo('stt')).toBe(true);
  });

  it('calls the gateway with the person token, the Gemini model and the audio', async () => {
    const f = vi.fn(() => Promise.resolve(resposta(200, { choices: [{ message: { content: 'Com o Genie One eu pergunto o TMAC.' } }] })));
    vi.stubGlobal('fetch', f);
    expect(await transcrever(wav, 'pt', 'tok-pessoa')).toBe('Com o Genie One eu pergunto o TMAC.');
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://example.cloud.databricks.com/ai-gateway/mlflow/v1/chat/completions?o=1234');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok-pessoa');
    const corpo = JSON.parse(init.body as string) as { model: string; messages: { content: { type: string; audio_url?: { url: string } }[] }[] };
    expect(corpo.model).toBe('system.ai.gemini-3-5-flash');
    expect(corpo.messages[0].content[1].audio_url?.url).toMatch(/^data:audio\/wav;base64,/);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('retries once after about 1.5 s on a 503', async () => {
    const f = vi.fn()
      .mockResolvedValueOnce(resposta(503, { error_code: 'TEMPORARILY_UNAVAILABLE' }))
      .mockResolvedValueOnce(resposta(200, { choices: [{ message: { content: 'Uso o Genie todo dia.' } }] }));
    vi.stubGlobal('fetch', f);
    const r = transcrever(wav, 'pt', 'tok');
    await vi.advanceTimersByTimeAsync(1000);
    expect(f).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(600);
    expect(await r).toBe('Uso o Genie todo dia.');
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('retries once on a network error, and only once', async () => {
    const f = vi.fn(() => Promise.reject(new TypeError('fetch failed')));
    vi.stubGlobal('fetch', f);
    const r = transcrever(wav, 'pt', 'tok').catch((e: Error) => e);
    await vi.advanceTimersByTimeAsync(2000);
    expect(((await r) as Error).message).toBe('fetch failed');
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('does not retry a 403 (no EXECUTE on the model or no ai-gateway scope)', async () => {
    const f = vi.fn(() => Promise.resolve(resposta(403, { error_code: 'PERMISSION_DENIED' })));
    vi.stubGlobal('fetch', f);
    await expect(transcrever(wav, 'pt', 'tok')).rejects.toThrow(/Unity Gateway 403/);
    await vi.advanceTimersByTimeAsync(5000);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('refuses without the person token and does not call anything', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    await expect(transcrever(wav, 'pt', '')).rejects.toThrow(/token da pessoa/);
    expect(f).not.toHaveBeenCalled();
  });

  it('warns on an empty answer and treats [silêncio] as no speech', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(resposta(200, { choices: [{ message: { content: '' }, finish_reason: 'stop' }] }))));
    expect(await transcrever(wav, 'pt', 'tok')).toBe('');
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/resposta vazia/));
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(resposta(200, { choices: [{ message: { content: '[silêncio]' } }] }))));
    expect(await transcrever(wav, 'pt', 'tok')).toBe('');
  });
});
