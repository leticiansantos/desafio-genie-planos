import { WorkspaceClient } from '@databricks/sdk-experimental';
import { host } from './genieOne';

/**
 * Model endpoints of the pitch, bound to the app in databricks.yml (CAN_QUERY) and named by install.sh.
 * Called straight through the SDK: the AppKit serving plugin drops audio and image parts (lesson from Process Discovery).
 */
export type Alias = 'default' | 'fast' | 'stt' | 'tts';
const ENV: Record<Alias, string> = {
  default: 'DATABRICKS_SERVING_ENDPOINT_NAME',
  fast: 'DATABRICKS_SERVING_ENDPOINT_FAST',
  stt: 'DATABRICKS_SERVING_ENDPOINT_STT',
  tts: 'DATABRICKS_SERVING_ENDPOINT_TTS',
};
/**
 * Speech to text through the Unity Gateway (DATABRICKS_SERVING_ENDPOINT_STT_TIPO=gateway): a Gemini model of system.ai called
 * with the PERSON's token (ai-gateway scope), so each call shows up per person in the gateway usage and audit. No serving
 * endpoint is bound to the app in this mode.
 */
const sttGateway = () => (process.env.DATABRICKS_SERVING_ENDPOINT_STT_TIPO ?? '').trim().toLowerCase() === 'gateway';
const modeloSttGateway = () => (process.env.STT_GATEWAY_MODELO ?? '').trim() || 'system.ai.gemini-3-5-flash';
export const temModelo = (a: Alias) => (a === 'stt' && sttGateway()) || Boolean(process.env[ENV[a]]);

let client: WorkspaceClient | null = null;
/**
 * Calls a model endpoint. With `vaga`, the call first takes a slot of that queue and keeps it until the HTTP request
 * itself settles: after a timeout the endpoint is still working on the payload, so the slot is not free yet.
 */
async function chamar(alias: Alias, payload: unknown, vaga?: () => Promise<() => void>): Promise<unknown> {
  const name = process.env[ENV[alias]];
  if (!name) throw new Error(`Modelo "${alias}" não configurado`);
  client ??= new WorkspaceClient({});
  const liberar = vaga ? await vaga() : () => {};
  let req: Promise<unknown>;
  try { req = pedido(name, payload); } catch (e) { liberar(); throw e; }
  // No call waits forever: a slow endpoint must not hang the end of a pitch.
  // A served Whisper on CPU takes about as long as the audio (60 s chunks): it gets more room than the chat models.
  const limite = alias === 'tts' ? 20_000 : alias === 'stt' ? 150_000 : 120_000;
  // The SDK request has no socket timeout: a stuck connection would hold the slot forever, so a watchdog frees it
  // some time after the limit (liberar runs once, whichever comes first).
  const vigia = setTimeout(liberar, limite + 30_000); vigia.unref?.();
  void req.then(() => { clearTimeout(vigia); liberar(); }, () => { clearTimeout(vigia); liberar(); });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tempo = new Promise<never>((_ok, falha) => { timer = setTimeout(() => falha(new Error(`Modelo "${alias}" não respondeu em ${limite / 1000} s`)), limite); });
  try { return await Promise.race([req, tempo]); } finally { clearTimeout(timer); }
}
function pedido(name: string, payload: unknown): Promise<unknown> {
  return (client as WorkspaceClient).apiClient.request({
    path: `/serving-endpoints/${encodeURIComponent(name)}/invocations`,
    method: 'POST',
    headers: new Headers({ 'Content-Type': 'application/json', Accept: 'application/json' }),
    payload,
    raw: false,
  });
}

/** Text of a chat completion, whether content comes as a string or as parts. */
function texto(raw: unknown): string {
  const msg = (raw as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]?.message?.content;
  if (typeof msg === 'string') return msg;
  if (Array.isArray(msg)) return msg.map((p) => (typeof p === 'object' && p && 'text' in p ? String((p as { text: unknown }).text) : '')).join('');
  return '';
}

/** Chat completion. No temperature: the current Claude endpoints refuse the parameter (BAD_REQUEST). */
export async function chat(alias: 'default' | 'fast' | 'stt', messages: unknown[], maxTokens: number): Promise<string> {
  const raw = await chamar(alias, { messages, max_tokens: maxTokens });
  const t = texto(raw).trim();
  // Reasoning models (GPT-OSS) spend part of max_tokens thinking: when the answer comes empty or cut, say why in the log.
  const c = (raw as { choices?: { finish_reason?: string }[]; usage?: unknown })?.choices?.[0];
  if (!t || c?.finish_reason === 'length') console.log(`[modelos] ${alias}: resposta ${t ? 'cortada' : 'vazia'} (finish_reason=${c?.finish_reason ?? '?'}, usage=${JSON.stringify((raw as { usage?: unknown })?.usage ?? null).slice(0, 300)})`);
  return t;
}

export const silencio = (t: string) => t.trim() === '' || /^\[?\s*sil[êe]ncio\s*\]?\.?$/i.test(t.trim());

/**
 * Vocabulary the transcription must keep, given to Whisper as a short sentence in the language spoken. A bare word list
 * ("Genie, Genie One, Databricks.") made Whisper loop on it in Spanish ("Genie One, Genie One, ...") and decode up to 4 times.
 */
const VOCABULARIO: Record<'pt' | 'en' | 'es', string> = {
  pt: 'Falo do Genie One e do Genie Pitch da Databricks.',
  en: 'I talk about Genie One and the Genie Pitch by Databricks.',
  es: 'Hablo del Genie One y del Genie Pitch de Databricks.',
};
/**
 * Which kind of endpoint transcribes: a chat model that hears audio (Gemini, the default) or the Whisper served by
 * scripts/registrar_whisper.py for workspaces without Gemini (MODEL_STT_TIPO=whisper in the installation file).
 */
const sttWhisper = () => (process.env.DATABRICKS_SERVING_ENDPOINT_STT_TIPO ?? '').trim().toLowerCase() === 'whisper';

/** Transcriptions at a time (env STT_CONCORRENCIA, default 2): more would only make every chunk slower on a CPU endpoint. */
export function concorrenciaStt(env: Record<string, string | undefined>): number {
  const v = (env.STT_CONCORRENCIA ?? '').trim();
  const n = /^\d+$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n >= 1 ? n : 2;
}
let emUso = 0; const fila: (() => void)[] = [];
/** Takes a transcription slot; the returned function frees it (once) or hands it straight to the next in line. */
function vagaStt(): Promise<() => void> {
  let livre = false;
  const liberar = () => { if (livre) return; livre = true; const prox = fila.shift(); if (prox) prox(); else emUso--; };
  if (emUso < concorrenciaStt(process.env)) { emUso++; return Promise.resolve(liberar); }
  return new Promise((ok) => fila.push(() => ok(liberar)));
}
/** Whisper sometimes returns the vocabulary sentence itself on a silent chunk: that is not speech. */
export function ecoDoVocabulario(t: string): boolean {
  const n = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const v = n(t);
  return v.length > 0 && Object.values(VOCABULARIO).some((f) => n(f).includes(v) || v === n(f));
}
async function transcreverWhisper(wav: Buffer, idioma: 'pt' | 'en' | 'es', naFila = true): Promise<string> {
  const out = (await chamar('stt', { dataframe_records: [{ audio: wav.toString('base64'), language: idioma, prompt: VOCABULARIO[idioma] }] }, naFila ? vagaStt : undefined)) as { predictions?: { text?: string }[] | { text?: string[] } };
  const p = out.predictions;
  const t = (Array.isArray(p) ? p[0]?.text : p?.text?.[0]) ?? '';
  // An empty answer on a real chunk is worth a line in the log (the wake-up sends silence on purpose).
  if (naFila && !t.trim()) console.warn('[pitch] transcrição vazia do Whisper');
  // Whisper writes the brand as it hears it: fix "Jini One", "GenAI One" and the like. A plain "GenAI" stays (it is a real term).
  return t.replace(/(^|[^\p{L}])(G[eê]n[ií]e?|Jini|GenAI|Eugenie)\s+(One|Uan|Wan)(?![\p{L}])/giu, '$1Genie One').replace(/(^|[^\p{L}])(Jini|Gen[ií])(?![\p{L}])/giu, '$1Genie').trim();
}

/** HTTP status of an SDK error (ApiError.statusCode, HttpError.code, or the usual other names), or null. */
export function statusHttp(e: unknown): number | null {
  if (!e || typeof e !== 'object') return null;
  const o = e as Record<string, unknown>;
  for (const v of [o.statusCode, o.status, o.httpStatusCode, o.code]) {
    if (typeof v === 'number' && Number.isInteger(v) && v >= 100 && v < 600) return v;
  }
  return null;
}

/**
 * Chat completion on the Unity Gateway with the person's token (the same route as the follow-up suggestions). One more try
 * after 1.5 s on a network error, 429 or 5xx; never on a timeout (the gateway is still working: sending again doubles the
 * load) nor on another 4xx (401/403 = no EXECUTE on the model or no ai-gateway scope: trying again cannot fix it).
 */
async function chatGateway(token: string, messages: unknown[], maxTokens: number, tentativa = 0): Promise<string> {
  const ws = (process.env.GENIE_ONE_WORKSPACE_ID ?? '').replace(/\D/g, '');
  const deNovo = async () => { await new Promise((ok) => setTimeout(ok, 1500)); return chatGateway(token, messages, maxTokens, 1); };
  let r: Response;
  try {
    // Below the 150 s a chunk may take end to end, so the retry still fits.
    r = await fetch(`${host()}/ai-gateway/mlflow/v1/chat/completions${ws ? `?o=${ws}` : ''}`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(60_000),
      body: JSON.stringify({ model: modeloSttGateway(), max_tokens: maxTokens, messages }),
    });
  } catch (e) {
    if (e instanceof TypeError && tentativa === 0) { console.log('[pitch] transcrição pelo gateway: nova tentativa:', e.message); return deNovo(); }
    throw e;
  }
  if (!r.ok) {
    const corpo = (await r.text().catch(() => '')).slice(0, 300);
    if ((r.status === 429 || r.status >= 500) && tentativa === 0) { console.log('[pitch] transcrição pelo gateway: nova tentativa:', r.status); return deNovo(); }
    if (r.status === 401 || r.status === 403) console.error(`[pitch] transcrição pelo gateway: ${r.status}: sem EXECUTE em ${modeloSttGateway()} ou sem o escopo ai-gateway no app.`, corpo);
    throw new Error(`Unity Gateway ${r.status}: ${corpo}`);
  }
  const raw: unknown = await r.json();
  const t = texto(raw).trim();
  // Like chat(): an empty or cut answer says why in the log (never the token or the audio).
  const c = (raw as { choices?: { finish_reason?: string }[] })?.choices?.[0];
  if (!t || c?.finish_reason === 'length') console.warn(`[pitch] transcrição pelo gateway: resposta ${t ? 'cortada' : 'vazia'} (finish_reason=${c?.finish_reason ?? '?'}, usage=${JSON.stringify((raw as { usage?: unknown })?.usage ?? null).slice(0, 300)})`);
  return t;
}

/** Literal transcription of one audio chunk of the pitch (WAV, 16 kHz mono). The audio is discarded right after. */
/** `token` is the person's (x-forwarded-access-token): required in gateway mode, ignored otherwise. */
export async function transcrever(wav: Buffer, idioma: 'pt' | 'en' | 'es' = 'pt', token = ''): Promise<string> {
  if (sttWhisper()) {
    // A served Whisper may still be waking up (it scales to zero): one more try before losing a minute of the pitch.
    // One more try only for a connection, wake-up or server error: after a timeout the endpoint is still working on the
    // same chunk (sending it again would double its load), and a 4xx would only fail again.
    const w = await transcreverWhisper(wav, idioma).catch(async (e: unknown) => {
      const m = (e as Error).message;
      const st = statusHttp(e);
      if (/não respondeu em/.test(m) || (st !== null && st >= 400 && st < 500)) throw e;
      console.log('[pitch] transcrição: nova tentativa:', m);
      await new Promise((ok) => setTimeout(ok, 1500)); // a moment for the endpoint to finish waking up
      return transcreverWhisper(wav, idioma);
    });
    return silencio(w) || ecoDoVocabulario(w) ? '' : w;
  }
  const mensagens = [{
    role: 'user',
    content: [
      { type: 'text', text: `Transcreva literalmente, em ${({ pt: 'português do Brasil', en: 'inglês', es: 'espanhol' })[idioma]}, o que a pessoa fala neste áudio. O tema é o Genie da Databricks: escreva sempre "Genie", "Genie One" e "Databricks" com essa grafia (a fala pode soar como "Jini", "Gení" ou "GenAI"). Responda só com a transcrição, em texto corrido e com pontuação, sem comentários. Se não houver fala inteligível, responda exatamente [silêncio].` },
      { type: 'audio_url', audio_url: { url: `data:audio/wav;base64,${wav.toString('base64')}` } },
    ],
  }];
  if (sttGateway() && !token) throw new Error('Sem o token da pessoa para a transcrição pelo Unity Gateway: abra o app de novo e autorize o acesso.');
  const t = sttGateway() ? await chatGateway(token, mensagens, 1500) : await chat('stt', mensagens, 1500);
  return silencio(t) ? '' : t;
}

/** What a shared screen shows, in a few sentences, without personal data. The image is never stored. */
export async function descreverTela(imagem: string): Promise<string> {
  return chat('fast', [{
    role: 'user',
    content: [
      { type: 'text', text: 'Esta é a tela que uma pessoa compartilhou durante um pitch sobre um caso de uso do Genie (Databricks). Descreva em até 4 frases, em português do Brasil: se é o Genie One (ou outra tela da Databricks, ou outro sistema), a pergunta feita ao Genie que aparece, a resposta mostrada (números, tabela, gráfico) e a consulta, se visível. Se não for o Genie, diga o que é. Não transcreva nomes de pessoas, e-mails ou documentos pessoais.' },
      { type: 'image_url', image_url: { url: imagem } },
    ],
  }], 400);
}

// ---------- voz da banca (Kokoro servido; o navegador fala quando não há modelo) ----------
const cacheVoz = new Map<string, Buffer>();
export async function sintetizar(frase: string): Promise<Buffer> {
  const hit = cacheVoz.get(frase);
  if (hit) return hit;
  const out = (await chamar('tts', { dataframe_records: [{ text: frase, voice: 'pf_dora', speed: 1.0 }] })) as { predictions?: { audio?: string }[] | { audio?: string[] } };
  const p = out.predictions;
  const b64 = Array.isArray(p) ? p[0]?.audio : p?.audio?.[0];
  if (!b64) throw new Error('A voz servida não devolveu áudio');
  const wav = Buffer.from(b64, 'base64');
  cacheVoz.set(frase, wav);
  if (cacheVoz.size > 20) cacheVoz.delete(cacheVoz.keys().next().value as string);
  return wav;
}
let ultimoDespertarStt = 0;
/** A served Whisper also scales to zero: opening the pitch room wakes it with half a second of silence. */
export function despertarStt(): void {
  if (!sttWhisper() || !temModelo('stt') || Date.now() - ultimoDespertarStt < 5 * 60_000) return;
  ultimoDespertarStt = Date.now();
  const n = 8000; // 0.5 s at 16 kHz, 16-bit mono
  const wav = Buffer.alloc(44 + n * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVE', 8); wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(16000, 24);
  wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
  transcreverWhisper(wav, 'pt', false).catch((e: unknown) => console.log('[pitch] transcrição acordando:', (e as Error).message));
}
let ultimoDespertar = 0;
/** The voice endpoint scales to zero: opening the pitch room wakes it, at most once every 5 minutes. */
export function despertarVoz(frase: string): void {
  if (!temModelo('tts') || Date.now() - ultimoDespertar < 5 * 60_000) return;
  ultimoDespertar = Date.now();
  sintetizar(frase).catch((e: unknown) => console.log('[pitch] voz acordando:', (e as Error).message));
}
