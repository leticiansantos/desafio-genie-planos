import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription, Button, Card, CardContent, Input, Label, Skeleton, Switch } from '@databricks/appkit-ui/react';
import { getJson, post } from '../api';
import { useMe } from '../lib/me';

const Opcoes = z.object({ dicasPergunta: z.boolean(), limitePerguntasDia: z.number() });
type Opcoes = z.infer<typeof Opcoes>;

/** Personalização: the question tips and the daily question limit, for everyone. */
export function OpcoesPerguntas() {
  const { recarregar } = useMe();
  const [orig, setOrig] = useState<Opcoes | null>(null);
  const [o, setO] = useState<Opcoes | null>(null);
  // Daily question limit: text while typing, parsed on save.
  const [limiteTxt, setLimiteTxt] = useState('0');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    getJson('/api/admin/marca', Opcoes.passthrough()).then((m) => {
      const v = { dicasPergunta: m.dicasPergunta, limitePerguntasDia: m.limitePerguntasDia };
      setOrig(v); setO(v); setLimiteTxt(String(v.limitePerguntasDia));
    }).catch((e: Error) => setMsg({ ok: false, t: e.message }));
  }, []);
  if (!o || !orig) return msg ? <Alert variant="destructive"><AlertDescription>{msg.t}</AlertDescription></Alert> : <Skeleton className="h-40 w-full" />;

  const limiteN = Number(limiteTxt);
  const limiteOk = /^\d{1,4}$/.test(limiteTxt.trim()) && limiteN <= 1000;
  const atual = { ...o, limitePerguntasDia: limiteOk ? limiteN : o.limitePerguntasDia };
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
        <p className="font-display text-lg">Qualidade e limite das perguntas</p>
        <p className="text-sm text-muted-foreground">Depois de cada resposta, o chat mostra a nota da pergunta. Os embaixadores não têm limite.</p>
      </div>
      <div className="flex items-start justify-between gap-4">
        <div><Label htmlFor="op-dicas" className="text-sm font-medium">Dicas enquanto a pessoa digita</Label>
          <p className="text-xs text-muted-foreground">Período, métrica, recorte e foco, abaixo do campo de pergunta.</p></div>
        <Switch id="op-dicas" checked={o.dicasPergunta} onCheckedChange={(v) => setO({ ...o, dicasPergunta: v })} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="op-limite" className="text-sm font-medium">Limite de perguntas por pessoa e dia</Label>
        <Input id="op-limite" inputMode="numeric" value={limiteTxt} onChange={(e) => setLimiteTxt(e.target.value.replace(/\D/g, '').slice(0, 4))} aria-invalid={!limiteOk} />
        <p className="text-xs text-muted-foreground">{limiteOk ? (limiteN === 0 ? 'Sem limite. Embaixadores nunca têm limite.' : `Até ${limiteN} perguntas por dia no Genie One e no agente. Embaixadores não têm limite.`) : 'Informe um número de 0 a 1000 (0 = sem limite).'}</p>
      </div>
      {msg && <Alert variant={msg.ok ? 'default' : 'destructive'}><AlertDescription>{msg.t}</AlertDescription></Alert>}
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button variant="ghost" disabled={!mudou || busy} onClick={() => { setO(orig); setLimiteTxt(String(orig.limitePerguntasDia)); setMsg(null); }}>Descartar</Button>
        <Button disabled={!mudou || busy || !limiteOk} onClick={() => void salvar()}>Salvar para todos</Button>
      </div>
    </CardContent></Card>
  );
}
