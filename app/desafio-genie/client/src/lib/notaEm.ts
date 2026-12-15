import type { Idioma } from '../i18n';

const JUNTA: Record<Idioma, string> = { pt: 'às', en: 'at', es: 'a las' };

/** When a score was reached, in Brasília time: "dd/mm às hh:mm" (en: "mm/dd at hh:mm"); empty when there is no date. */
export function fmtNotaEm(iso: string, idioma: Idioma): string {
  const dt = new Date(iso);
  if (!iso || Number.isNaN(dt.getTime())) return '';
  const partes = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(dt);
  const p = (tipo: string) => partes.find((x) => x.type === tipo)?.value ?? '';
  const data = idioma === 'en' ? `${p('month')}/${p('day')}` : `${p('day')}/${p('month')}`;
  return `${data} ${JUNTA[idioma]} ${p('hour')}:${p('minute')}`;
}
