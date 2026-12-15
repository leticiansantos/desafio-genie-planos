import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription, Button, Card, CardContent, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Skeleton, Switch } from '@databricks/appkit-ui/react';
import { getJson, post } from '../api';
import { formatarCusto } from '../lib/custo';
import { MSG_NUMERO, parseNumero } from '../lib/numero';
import { useMe } from '../lib/me';

const Opcoes = z.object({ custoVisivel: z.boolean(), moeda: z.enum(['USD', 'BRL']), cambio: z.number(), dicasPergunta: z.boolean(),
  limitePerguntasDia: z.number(), valorHora: z.number().nullable() });
type Opcoes = z.infer<typeof Opcoes>;

/** Personalização: how the question cost and the question tips appear to everyone. */
export function OpcoesPerguntas() {
  const { recarregar } = useMe();
  const [orig, setOrig] = useState<Opcoes | null>(null);
  const [o, setO] = useState<Opcoes | null>(null);
  const [cambioTxt, setCambioTxt] = useState('');
  // Value of the hour (R$) and daily question limit: text while typing, parsed on save.
  const [horaTxt, setHoraTxt] = useState('');
  const [limiteTxt, setLimiteTxt] = useState('0');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    getJson('/api/admin/marca', Opcoes.passthrough()).then((m) => {
      const v = { custoVisivel: m.custoVisivel, moeda: m.moeda, cambio: m.cambio, dicasPergunta: m.dicasPergunta, limitePerguntasDia: m.limitePerguntasDia, valorHora: m.valorHora };
      setOrig(v); setO(v); setCambioTxt(String(v.cambio).replace('.', ','));
      setHoraTxt(v.valorHora === null ? '' : String(v.valorHora).replace('.', ',')); setLimiteTxt(String(v.limitePerguntasDia));
    }).catch((e: Error) => setMsg({ ok: false, t: e.message }));
  }, []);
  if (!o || !orig) return msg ? <Alert variant="destructive"><AlertDescription>{msg.t}</AlertDescription></Alert> : <Skeleton className="h-40 w-full" />;

  const cambio = Number(cambioTxt.replace(',', '.'));
  const cambioOk = o.moeda === 'USD' || (cambio >= 1 && cambio <= 20);
  const horaP = parseNumero(horaTxt);
  const horaN = horaP.valor;
  const horaOk = horaP.valido && (horaN === null || horaN <= 100000);
  const limiteN = Number(limiteTxt);
  const limiteOk = /^\d{1,4}$/.test(limiteTxt.trim()) && limiteN <= 1000;
  const atual = { ...o, cambio: cambioOk && o.moeda === 'BRL' ? cambio : o.cambio, valorHora: horaOk ? horaN : o.valorHora, limitePerguntasDia: limiteOk ? limiteN : o.limitePerguntasDia };
  const mudou = JSON.stringify(atual) !== JSON.stringify(orig);
  const salvar = async () => {
    setBusy(true);
    const r = await post('/api/admin/marca', atual);
    setBusy(false);
    if (!r.ok) { setMsg({ ok: false, t: r.error ?? 'Erro' }); return; }
    setOrig(atual); setO(atual); setMsg({ ok: true, t: 'Salvo. Vale para todos na próxima resposta do Genie.' }); recarregar();
  };

  return (
    <Card className="shadow-none py-0"><CardContent className="p-4 sm:p-5 space-y-4">
      <div>
        <p className="font-display text-lg">Custo e qualidade das perguntas</p>
        <p className="text-sm text-muted-foreground">Depois de cada resposta, o chat mostra o custo estimado de warehouse e a nota da pergunta. Os embaixadores sempre veem o custo.</p>
      </div>
      <div className="flex items-start justify-between gap-4">
        <div><Label htmlFor="op-custo" className="text-sm font-medium">Mostrar o custo aos participantes</Label>
          <p className="text-xs text-muted-foreground">Desligado, o participante vê só a nota da pergunta.</p></div>
        <Switch id="op-custo" checked={o.custoVisivel} onCheckedChange={(v) => setO({ ...o, custoVisivel: v })} />
      </div>
      <div className="flex items-start justify-between gap-4">
        <div><Label htmlFor="op-dicas" className="text-sm font-medium">Dicas enquanto a pessoa digita</Label>
          <p className="text-xs text-muted-foreground">Período, métrica, recorte e foco, abaixo do campo de pergunta.</p></div>
        <Switch id="op-dicas" checked={o.dicasPergunta} onCheckedChange={(v) => setO({ ...o, dicasPergunta: v })} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="op-hora" className="text-sm font-medium">Custo de uma hora de trabalho (R$)</Label>
          <Input id="op-hora" inputMode="decimal" value={horaTxt} onChange={(e) => setHoraTxt(e.target.value.replace(/[^\d,.]/g, '').slice(0, 9))} aria-invalid={!horaOk} placeholder="ex.: 120" />
          {!horaOk && <p role="alert" className="text-xs font-medium text-[var(--bad)]">{MSG_NUMERO}</p>}
          <p className="text-xs text-muted-foreground">Transforma horas economizadas em R$ na aba Ganhos. Confirme o valor com a área financeira. Vazio: ganhos em horas não viram R$.</p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="op-limite" className="text-sm font-medium">Limite de perguntas por pessoa e dia</Label>
          <Input id="op-limite" inputMode="numeric" value={limiteTxt} onChange={(e) => setLimiteTxt(e.target.value.replace(/\D/g, '').slice(0, 4))} aria-invalid={!limiteOk} />
          <p className="text-xs text-muted-foreground">{limiteOk ? (limiteN === 0 ? 'Sem limite. Embaixadores nunca têm limite.' : `Até ${limiteN} perguntas por dia no Genie One e no agente. Embaixadores não têm limite.`) : 'Informe um número de 0 a 1000 (0 = sem limite).'}</p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-sm font-medium">Moeda</Label>
          <Select value={o.moeda} onValueChange={(v) => setO({ ...o, moeda: v === 'BRL' ? 'BRL' : 'USD' })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="USD">Dólar (preço de lista)</SelectItem><SelectItem value="BRL">Real, com câmbio informado</SelectItem></SelectContent>
          </Select>
        </div>
        {o.moeda === 'BRL' && (
          <div className="space-y-1">
            <Label htmlFor="op-cambio" className="text-sm font-medium">Câmbio (R$ por US$)</Label>
            <Input id="op-cambio" inputMode="decimal" value={cambioTxt} onChange={(e) => setCambioTxt(e.target.value.replace(/[^\d,.]/g, '').slice(0, 6))} aria-invalid={!cambioOk} />
            <p className="text-xs text-muted-foreground">{cambioOk ? `Exemplo: US$ 0,007 aparece como ${formatarCusto(0.007, { moeda: 'BRL', cambio })}.` : 'Informe um valor entre 1 e 20.'}</p>
          </div>
        )}
      </div>
      {msg && <Alert variant={msg.ok ? 'default' : 'destructive'}><AlertDescription>{msg.t}</AlertDescription></Alert>}
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button variant="ghost" disabled={!mudou || busy} onClick={() => { setO(orig); setCambioTxt(String(orig.cambio).replace('.', ',')); setHoraTxt(orig.valorHora === null ? '' : String(orig.valorHora).replace('.', ',')); setLimiteTxt(String(orig.limitePerguntasDia)); setMsg(null); }}>Descartar</Button>
        <Button disabled={!mudou || busy || !cambioOk || !horaOk || !limiteOk} onClick={() => void salvar()}>Salvar para todos</Button>
      </div>
    </CardContent></Card>
  );
}
