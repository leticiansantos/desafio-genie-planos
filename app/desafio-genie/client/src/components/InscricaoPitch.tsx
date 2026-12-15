import { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription, Button, Input, Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue, Textarea } from '@databricks/appkit-ui/react';
import { Mic } from 'lucide-react';
import { getJson, post } from '../api';
import { FotoCamiseta } from './PremiosJornada';
import { useIdioma } from '../i18n';
import { numeroDe, parseNumero } from '../lib/numero';

const CasosSchema = z.object({
  ativo: z.boolean(),
  workshops: z.array(z.object({ id: z.string(), nome: z.string() })).default([]),
  casos: z.array(z.object({ id: z.string(), workshop: z.string(), area: z.string(), titulo: z.string() })).default([]),
  meus: z.array(z.object({ id: z.string(), titulo: z.string() })).default([]),
});
const PlanilhasSchema = z.object({ planilhas: z.array(z.object({ arquivo: z.string(), tabela: z.string() })) });

export interface Inscricao {
  tema: string; casoId: string | null; fonte: string; problema: string; camiseta: string; unidade: string;
  ganho?: { indicador: string; unidade: string | null; linhaBase: number | null; meta: number | null; validador: string } | null;
}
const UNIDADES_MEDIDA = ['horas_semana', 'reais_mes', 'percentual', 'outra'] as const;
const TAMANHOS = ['PP', 'P', 'M', 'G', 'GG', 'XGG'];
const NOVO = '__novo__';

/**
 * Genie Pitch sign-up (step 4 of phase 1): theme, starting case, the data the pitch will use and the T-shirt (for the
 * top 200 of the pitch ranking). Open from now until the end of the pitch window; it can be edited.
 */
export function InscricaoPitch({ atual, area, onFeito, onCancelar }: { atual: Inscricao | null; area: string | null; onFeito: () => void; onCancelar: () => void }) {
  const { t } = useIdioma();
  const [casos, setCasos] = useState<z.infer<typeof CasosSchema> | null>(null);
  const [planilhas, setPlanilhas] = useState<{ arquivo: string; tabela: string }[]>([]);
  useEffect(() => {
    getJson('/api/dados/casos', CasosSchema).then(setCasos).catch(() => setCasos(null));
    getJson('/api/dados/planilhas', PlanilhasSchema).then((x) => setPlanilhas(x.planilhas)).catch(() => setPlanilhas([]));
  }, []);
  const [tema, setTema] = useState(atual?.tema ?? '');
  const [caso, setCaso] = useState(atual?.casoId ?? NOVO);
  const [fonte, setFonte] = useState(atual?.fonte ?? 'genie_one');
  const [problema, setProblema] = useState(atual?.problema ?? '');
  const [tam, setTam] = useState(atual?.camiseta ?? '');
  const [un, setUn] = useState(atual?.unidade ?? '');
  // Optional measurement: indicator, baseline and goal (numbers).
  const [indicador, setIndicador] = useState(atual?.ganho?.indicador ?? '');
  const [unidadeMedida, setUnidadeMedida] = useState<string>(atual?.ganho?.unidade ?? '');
  const [linhaBase, setLinhaBase] = useState(atual?.ganho?.linhaBase != null ? String(atual.ganho.linhaBase) : '');
  const [meta, setMeta] = useState(atual?.ganho?.meta != null ? String(atual.ganho.meta) : '');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  // The cases of the person's area come first; then the other workshops.
  const grupos = useMemo(() => {
    if (!casos?.ativo) return [];
    const nome = new Map(casos.workshops.map((w) => [w.id, w.nome]));
    const daArea = casos.casos.filter((c) => area && c.area.toLowerCase().includes(area.toLowerCase().split(/[ /]/)[0]));
    const outros = casos.casos.filter((c) => !daArea.includes(c));
    const porWs = new Map<string, typeof outros>();
    for (const c of outros) porWs.set(c.workshop, [...(porWs.get(c.workshop) ?? []), c]);
    return [...(daArea.length ? [{ rotulo: area ?? '', casos: daArea }] : []), ...[...porWs].map(([w, cs]) => ({ rotulo: nome.get(w) ?? w, casos: cs }))];
  }, [casos, area]);
  const escolherCaso = (v: string) => {
    setCaso(v);
    const c = casos?.casos.find((x) => x.id === v) ?? casos?.meus.find((x) => x.id === v);
    if (c && !tema.trim()) setTema(c.titulo);
  };
  const faltam = [tema.trim().length < 3 && t('jornada.inscricao.tema'), problema.trim().length < 5 && t('jornada.inscricao.faltaProblema'), !tam && t('jornada.inscricao.camiseta'), un.trim().length < 2 && t('jornada.inscricao.unidade')].filter(Boolean) as string[];
  // Numbers of the measurement: an invalid one blocks the sign-up and says what to type.
  const medicaoOk = parseNumero(linhaBase).valido && parseNumero(meta).valido;
  const pronto = faltam.length === 0;
  const enviar = async () => {
    setEnviando(true); setErro(null);
    const temGanho = Boolean(indicador.trim() || unidadeMedida || linhaBase.trim() || meta.trim());
    const ganho = temGanho ? { indicador: indicador.trim(), unidade: unidadeMedida || null, linhaBase: numeroDe(linhaBase), meta: numeroDe(meta), validador: '' } : null;
    const r = await post('/api/jornada/inscricao', { tema, casoId: caso === NOVO ? null : caso, fonte, problema, camiseta: tam, unidade: un, ganho });
    setEnviando(false);
    if (r.ok) onFeito(); else setErro(r.error ?? t('jornada.inscricao.erro'));
  };
  // Real labels tied to their fields: screen readers announce the name of each one.
  const rotulo = (txt: string, id?: string) => (id ? <label htmlFor={id} className="block text-xs font-medium text-muted-foreground">{txt}</label> : <div className="text-xs font-medium text-muted-foreground">{txt}</div>);
  return (
    <div className="mt-2 space-y-4 rounded-lg border border-[var(--brand)]/40 bg-[var(--brand-soft)]/30 p-4 text-sm">
      <div className="flex items-center gap-2 font-medium"><Mic className="size-4 text-[var(--brand)]" />{t('jornada.inscricao.titulo')}</div>
      {/* Without workshop cases or own cases the only option would be "a new case": the field is hidden. */}
      {((casos?.meus.length ?? 0) > 0 || grupos.length > 0) && <div className="space-y-1">{rotulo(t('jornada.inscricao.caso'))}
        <Select value={caso} onValueChange={escolherCaso}>
          <SelectTrigger className="bg-card"><SelectValue placeholder={t('jornada.inscricao.escolhaCaso')} /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NOVO}>{t('jornada.inscricao.casoNovo')}</SelectItem>
            {(casos?.meus.length ?? 0) > 0 && <SelectGroup><SelectLabel>{t('jornada.inscricao.casoProprio')}</SelectLabel>{casos!.meus.map((c) => <SelectItem key={c.id} value={c.id}>{c.titulo}</SelectItem>)}</SelectGroup>}
            {grupos.map((g) => <SelectGroup key={g.rotulo}><SelectLabel>{g.rotulo}</SelectLabel>{g.casos.map((c) => <SelectItem key={c.id} value={c.id}>{c.titulo}</SelectItem>)}</SelectGroup>)}
          </SelectContent>
        </Select>
      </div>}
      <div className="space-y-1">{rotulo(t('jornada.inscricao.tema'), 'insc-tema')}<Input id="insc-tema" className="bg-card" value={tema} maxLength={120} onChange={(e) => setTema(e.target.value)} placeholder={t('jornada.inscricao.temaPh')} /></div>
      <div className="space-y-1">{rotulo(t('jornada.inscricao.problema'), 'insc-problema')}<Textarea id="insc-problema" className="bg-card min-h-16" value={problema} maxLength={300} onChange={(e) => setProblema(e.target.value)} /></div>
      <div className="space-y-1.5">{rotulo(t('jornada.inscricao.fonte'))}
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant={fonte === 'genie_one' ? 'default' : 'outline'} onClick={() => setFonte('genie_one')}>{t('jornada.inscricao.fonteGenieOne')}</Button>
          {planilhas.filter((p, i) => planilhas.findIndex((q) => q.arquivo === p.arquivo) === i).map((p) => <Button key={p.tabela} size="sm" variant={fonte === `planilha:${p.tabela}` ? 'default' : 'outline'} onClick={() => setFonte(`planilha:${p.tabela}`)}>{t('jornada.inscricao.fontePlanilha')}: {p.arquivo}</Button>)}
        </div>
        {planilhas.length === 0 && <p className="text-xs text-muted-foreground">{t('jornada.inscricao.semPlanilha')}</p>}
      </div>
      <div className="space-y-1.5">{rotulo(t('jornada.inscricao.camiseta'))}
        <div className="flex flex-wrap items-center gap-1.5"><FotoCamiseta className="size-12 mr-1" />{TAMANHOS.map((x) => <Button key={x} size="sm" variant={tam === x ? 'default' : 'outline'} className="h-8 w-12" onClick={() => setTam(x)}>{x}</Button>)}</div>
        <Input className="bg-card" aria-label={t('jornada.inscricao.unidade')} value={un} maxLength={120} onChange={(e) => setUn(e.target.value)} placeholder={t('jornada.inscricao.unidade')} />
        <p className="text-xs text-muted-foreground">{t('jornada.inscricao.regra')}</p>
      </div>
      <div className="space-y-3 rounded-md border border-dashed bg-card/60 p-3">
        <div className="text-sm font-medium">{t('jornada.medicao.titulo')}</div>
        <p className="text-xs text-muted-foreground">{t('jornada.medicao.texto')}</p>
        <div className="space-y-1">{rotulo(t('jornada.medicao.indicador'), 'med-indicador')}<Input id="med-indicador" className="bg-card" value={indicador} maxLength={160} placeholder={t('jornada.medicao.indicadorPh')} onChange={(e) => setIndicador(e.target.value)} /></div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">{rotulo(t('jornada.medicao.unidade'))}
            <Select value={unidadeMedida || undefined} onValueChange={setUnidadeMedida}>
              <SelectTrigger className="bg-card" aria-label={t('jornada.medicao.unidadeAria')}><SelectValue placeholder={t('jornada.medicao.unidade')} /></SelectTrigger>
              <SelectContent>{UNIDADES_MEDIDA.map((u) => <SelectItem key={u} value={u}>{t(`jornada.medicao.${u === 'horas_semana' ? 'horas' : u === 'reais_mes' ? 'reais' : u}`)}</SelectItem>)}</SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{t('jornada.medicao.unidadeAjuda')}</p>
          </div>
          <div className="space-y-1">{rotulo(t('jornada.medicao.linhaBase'), 'med-base')}<Input id="med-base" inputMode="decimal" className="bg-card" value={linhaBase} aria-invalid={!parseNumero(linhaBase).valido} onChange={(e) => setLinhaBase(e.target.value.slice(0, 15))} />
            <p className="text-xs text-muted-foreground">{t('jornada.medicao.numeroAjuda')}</p>
            {!parseNumero(linhaBase).valido && <p role="alert" className="text-xs font-medium text-[var(--bad)]">{t('jornada.medicao.erroNumero')}</p>}</div>
          <div className="space-y-1">{rotulo(t('jornada.medicao.meta'), 'med-meta')}<Input id="med-meta" inputMode="decimal" className="bg-card" value={meta} aria-invalid={!parseNumero(meta).valido} onChange={(e) => setMeta(e.target.value.slice(0, 15))} />
            <p className="text-xs text-muted-foreground">{t('jornada.medicao.numeroAjuda')}</p>
            {!parseNumero(meta).valido && <p role="alert" className="text-xs font-medium text-[var(--bad)]">{t('jornada.medicao.erroNumero')}</p>}</div>
        </div>
        {linhaBase.trim() === '' && <p role="status" className="text-xs font-medium text-[var(--warn)]">{t('jornada.medicao.semBase')}</p>}
      </div>
      {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
      <p className="text-xs leading-snug text-muted-foreground">{t('jornada.inscricao.consentimento')}</p>
      {!pronto && <p role="status" className="text-xs font-medium text-[var(--warn)]">{t('jornada.erros.falta', { itens: faltam.join(', ').toLowerCase() })}</p>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void enviar()} disabled={!pronto || !medicaoOk || enviando}>{atual ? t('jornada.inscricao.atualizar') : t('jornada.inscricao.enviar')}</Button>
        <Button variant="ghost" onClick={onCancelar}>{t('jornada.inscricao.cancelar')}</Button>
      </div>
    </div>
  );
}
