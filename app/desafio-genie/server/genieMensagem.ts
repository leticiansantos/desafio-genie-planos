import { ErroDados, host } from './genieOne';

/**
 * A Genie answer as the Genie API has it, read with the person's token: points and checklist steps are credited only for a
 * message that really exists in the person's conversation and is COMPLETED (a messageId typed by hand earns nothing).
 */
export interface MensagemValidada { pergunta: string; statementIds: string[] }
interface MensagemGenie { content?: string; status?: string; attachments?: { query?: { statement_id?: string } }[] }

/** Ids of a Genie conversation or message, as the routes accept them. */
export const ID_GENIE = /^[\w-]{1,100}$/;

export async function validarMensagemGenie(token: string, spaceId: string, conversationId: string, messageId: string): Promise<MensagemValidada> {
  if (!spaceId) throw new ErroDados(503, 'O Genie desta instalação não está configurado.');
  const url = `${host()}/api/2.0/genie/spaces/${encodeURIComponent(spaceId)}/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`;
  const indisponivel = () => new ErroDados(503, 'Não consegui confirmar a resposta no Genie agora. Tente de novo.');
  let r: Response;
  try { r = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) }); } catch (e) {
    console.error('[genie] validar mensagem:', (e as Error).message);
    throw indisponivel();
  }
  // Answers that trying again cannot fix: an expired token (open the app again) or an id Genie rejects.
  if (r.status === 401) throw new ErroDados(401, 'O Genie recusou o seu login: abra o app de novo e autorize o acesso.');
  if (r.status === 400 || r.status === 403 || r.status === 404) throw new ErroDados(403, 'Não encontrei essa resposta do Genie na sua conta.');
  if (!r.ok) {
    console.error('[genie] validar mensagem:', r.status);
    throw r.status === 429 || r.status >= 500 ? indisponivel() : new ErroDados(409, 'O Genie ainda não confirmou essa resposta. Tente de novo.');
  }
  const m = (await r.json().catch(() => null)) as MensagemGenie | null;
  if (!m) throw indisponivel();
  if (m.status !== 'COMPLETED') throw new ErroDados(409, 'Essa resposta do Genie ainda não terminou. Tente de novo em instantes.');
  const statementIds = [...new Set((m.attachments ?? []).map((a) => a.query?.statement_id).filter((x): x is string => typeof x === 'string' && /^[0-9a-f-]{8,64}$/i.test(x)))].slice(0, 5);
  return { pergunta: (m.content ?? '').trim().slice(0, 2000), statementIds };
}
