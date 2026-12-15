import { useState } from 'react';
import { Alert, AlertDescription, Button, Card, CardContent, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Textarea } from '@databricks/appkit-ui/react';
import { CalendarPlus, Rocket } from 'lucide-react';
import { useTrava } from '../lib/trava';
import { post } from '../api';
import { useIdioma } from '../i18n';
import { useMe } from '../lib/me';
import { numeroDe, parseNumero } from '../lib/numero';

/**
 * Interest in a workshop, for the ambassadors to plan the schedule (CSV in Embaixadores). Two entries: "Levar meu caso para a
 * próxima rodada" (workshop showcase) and "Quero um workshop para a minha área" (novaArea: areas that never had one).
 */
export function InteresseDialog({ aberto, onFechar, novaArea = false }: { aberto: boolean; onFechar: () => void; novaArea?: boolean }) {
  const { t } = useIdioma();
  const { me } = useMe();
  const [area, setArea] = useState(me?.participante?.area ?? ''); const [caso, setCaso] = useState(''); const [dados, setDados] = useState(''); const [periodo, setPeriodo] = useState('');
  // Optional hours per week today on this activity and the goal: they size the gain of the workshop case.
  const [horasHoje, setHorasHoje] = useState(''); const [horasMeta, setHorasMeta] = useState('');
  const [erro, setErro] = useState<string | null>(null); const [ok, setOk] = useState(false);
  const { ocupado, rodar } = useTrava();
  const enviar = () => rodar(async () => { setErro(null); const r = await post('/api/dados/interesse', { area, caso, dados, periodo, horasHoje: numeroDe(horasHoje), horasMeta: numeroDe(horasMeta) }); if (r.ok) setOk(true); else setErro(r.error ?? t('jornada.interesse.erro')); });
  const per = ['p1', 'p2', 'p3', 'p4'] as const; // keys go to the server; the CSV shows the Portuguese label
  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o) { onFechar(); setOk(false); } }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{t(novaArea ? 'jornada.pedido.titulo' : 'jornada.interesse.titulo')}</DialogTitle><DialogDescription>{t(novaArea ? 'jornada.pedido.dialogo' : 'jornada.interesse.texto')}</DialogDescription></DialogHeader>
        {ok ? <div className="flex flex-col items-center gap-3 py-6 text-center"><Rocket className="size-10 text-[var(--brand)]" /><p className="font-medium">{t('jornada.interesse.obrigado')}</p><Button onClick={onFechar}>OK</Button></div> : (
          <div className="space-y-3 text-sm">
            <div className="space-y-1"><label htmlFor="interesse-area" className="text-xs font-medium text-muted-foreground">{t('jornada.interesse.area')}</label><Input id="interesse-area" value={area} maxLength={80} onChange={(e) => setArea(e.target.value)} /></div>
            <div className="space-y-1"><label htmlFor="interesse-caso" className="text-xs font-medium text-muted-foreground">{t(novaArea ? 'jornada.pedido.caso' : 'jornada.interesse.caso')}</label><Textarea id="interesse-caso" rows={3} value={caso} maxLength={600} onChange={(e) => setCaso(e.target.value)} /></div>
            <div className="space-y-1"><label htmlFor="interesse-dados" className="text-xs font-medium text-muted-foreground">{t('jornada.interesse.dados')}</label><Input id="interesse-dados" value={dados} maxLength={300} onChange={(e) => setDados(e.target.value)} /></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1"><label htmlFor="interesse-horas-hoje" className="text-xs font-medium text-muted-foreground">{t('jornada.medicao.horasHoje')}</label><Input id="interesse-horas-hoje" inputMode="decimal" value={horasHoje} maxLength={10} aria-invalid={!parseNumero(horasHoje).valido} onChange={(e) => setHorasHoje(e.target.value)} />
                <p className="text-xs text-muted-foreground">{t('jornada.medicao.numeroAjuda')}</p></div>
              <div className="space-y-1"><label htmlFor="interesse-horas-meta" className="text-xs font-medium text-muted-foreground">{t('jornada.medicao.horasMeta')}</label><Input id="interesse-horas-meta" inputMode="decimal" value={horasMeta} maxLength={10} aria-invalid={!parseNumero(horasMeta).valido} onChange={(e) => setHorasMeta(e.target.value)} />
                <p className="text-xs text-muted-foreground">{t('jornada.medicao.numeroAjuda')}</p></div>
            </div>
            <div className="space-y-1.5"><div className="text-xs font-medium text-muted-foreground">{t(novaArea ? 'jornada.pedido.periodo' : 'jornada.interesse.periodo')}</div>
              <div className="flex flex-wrap gap-1.5">{per.map((p) => <Button key={p} size="sm" variant={periodo === p ? 'default' : 'outline'} onClick={() => setPeriodo(p)}>{t(`jornada.interesse.${p}`)}</Button>)}</div></div>
            {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
            {(area.trim().length < 2 || caso.trim().length < 5) && <p role="status" className="text-xs text-muted-foreground">{t(novaArea ? 'jornada.pedido.falta' : 'jornada.interesse.falta')}</p>}
            {(!parseNumero(horasHoje).valido || !parseNumero(horasMeta).valido) && <p role="alert" className="text-xs font-medium text-[var(--bad)]">{t('jornada.medicao.erroNumero')}</p>}
            <Button disabled={area.trim().length < 2 || caso.trim().length < 5 || !parseNumero(horasHoje).valido || !parseNumero(horasMeta).valido || ocupado} onClick={() => void enviar()}>{t('jornada.interesse.enviar')}</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * "Quero um workshop para a minha área": for companies whose business areas have not had a workshop yet (no workshop cases
 * in this install). Shown on the home page and in Meus dados; the requests form the next year's workshop calendar.
 */
export function PedidoWorkshop({ compacto = false }: { compacto?: boolean }) {
  const { t } = useIdioma();
  const [aberto, setAberto] = useState(false);
  return (
    <Card className="py-0 gap-0 border-[var(--brand)]/40 bg-[var(--brand-soft)]/40">
      <CardContent className={`flex flex-col gap-3 px-5 ${compacto ? 'py-3.5' : 'py-4'} sm:flex-row sm:items-center`}>
        <CalendarPlus className="size-8 shrink-0 text-[var(--brand)]" aria-hidden />
        <div className="flex-1 space-y-0.5">
          <div className="font-medium">{t('jornada.pedido.titulo')}</div>
          <p className="text-sm text-muted-foreground">{t('jornada.pedido.texto')}</p>
        </div>
        <Button className="shrink-0" onClick={() => setAberto(true)}>{t('jornada.pedido.botao')}</Button>
      </CardContent>
      <InteresseDialog aberto={aberto} onFechar={() => setAberto(false)} novaArea />
    </Card>
  );
}
