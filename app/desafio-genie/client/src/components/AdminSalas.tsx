import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription, Badge, Button, Card, CardContent, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@databricks/appkit-ui/react';
import { Download } from 'lucide-react';
import { getJson } from '../api';
import { Kpi, LoadError } from './ui';

const SalasSchema = z.object({
  hoje: z.string(), erroLista: z.string().nullable(), erroUso: z.string().nullable(), total: z.number(),
  manter: z.number(), revisar: z.number(), candidatas: z.number(), semDados: z.number(),
  salas: z.array(z.object({
    id: z.string(), titulo: z.string(), descricao: z.string(), warehouse: z.string(), ultimoUso: z.string().nullable(),
    perguntas30: z.number(), pessoas30: z.number(), perguntas90: z.number(), pessoas90: z.number(),
    classificacao: z.enum(['manter', 'revisar', 'candidata_arquivar', 'sem_dados']), motivo: z.string(),
  })),
});
type Salas = z.infer<typeof SalasSchema>;
const CLASSE: Record<string, { rotulo: string; variante: 'default' | 'secondary' | 'outline' | 'destructive' }> = {
  manter: { rotulo: 'manter', variante: 'secondary' },
  revisar: { rotulo: 'revisar', variante: 'outline' },
  candidata_arquivar: { rotulo: 'candidata a arquivar', variante: 'outline' },
  sem_dados: { rotulo: 'sem leitura', variante: 'outline' },
};

/**
 * Salas de Genie (ambassadors, read only): the Genie rooms the ambassador can see, with their use in the last 90 days.
 * Nothing is changed or deleted here; "candidata a arquivar" is a suggestion for whoever owns the room.
 */
export function AdminSalas() {
  const [d, setD] = useState<Salas | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const load = useCallback(() => {
    getJson('/api/admin/salas-genie', SalasSchema).then((x) => { setD(x); setErro(null); }).catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(load, [load]);
  if (erro) return <LoadError what={`Não foi possível carregar as salas (${erro}).`} onRetry={load} />;
  if (!d) return <div className="space-y-3"><Skeleton className="h-24 w-full" /><Skeleton className="h-64 w-full" /></div>;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        Comece pelas salas marcadas como candidatas a arquivar. Esta tela não apaga nada: confirme com o dono de cada sala antes de arquivar.
        Manter: uso nos últimos 60 dias. Revisar: sem uso há mais de 60 dias. Candidata a arquivar: sem uso em 90 dias, ou nome de teste, cópia ou versão antiga e sem uso há 60 dias.
      </p>
      {d.erroLista && <Alert variant="destructive"><AlertDescription>{d.erroLista}</AlertDescription></Alert>}
      {d.erroUso && <Alert variant="destructive"><AlertDescription>{d.erroUso}</AlertDescription></Alert>}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Kpi label="Salas visíveis" value={String(d.total)} note="com o seu login" />
        <Kpi label="Manter" value={String(d.manter)} note="uso nos últimos 60 dias" />
        <Kpi label="Revisar" value={String(d.revisar)} note="sem uso há mais de 60 dias" />
        <Kpi accent label="Candidatas a arquivar" value={String(d.candidatas)} note="para o dono da sala decidir" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg">Lista de salas</h2>
        <Button size="sm" variant="outline" asChild><a href="/api/admin/salas-genie.csv"><Download className="size-4" />Baixar CSV</a></Button>
      </div>
      {d.salas.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{d.erroLista ? 'Sem lista de salas para mostrar.' : 'Nenhuma sala Genie visível com o seu login.'}</p>
      ) : (
        <Card className="shadow-none py-0"><CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader><TableRow>
              <TableHead className="pl-4">Sala</TableHead><TableHead>Classificação</TableHead><TableHead>Motivo</TableHead>
              <TableHead>Último uso</TableHead><TableHead className="text-right">Perguntas 30 dias</TableHead><TableHead className="text-right">Pessoas 30 dias</TableHead>
              <TableHead className="text-right">Perguntas 90 dias</TableHead><TableHead className="text-right pr-4">Pessoas 90 dias</TableHead>
            </TableRow></TableHeader>
            <TableBody>{d.salas.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="pl-4"><div className="font-medium">{s.titulo || '(sem título)'}</div><div className="text-[10px] text-muted-foreground break-all" title={s.id}>{s.id}</div></TableCell>
                <TableCell><Badge variant={CLASSE[s.classificacao].variante}>{CLASSE[s.classificacao].rotulo}</Badge></TableCell>
                <TableCell className="text-xs text-muted-foreground max-w-56">{s.motivo}</TableCell>
                <TableCell className="tnum text-xs">{s.ultimoUso ?? (s.classificacao === 'sem_dados' ? '-' : 'sem uso em 90 dias')}</TableCell>
                <TableCell className="text-right tnum">{s.perguntas30}</TableCell>
                <TableCell className="text-right tnum">{s.pessoas30}</TableCell>
                <TableCell className="text-right tnum">{s.perguntas90}</TableCell>
                <TableCell className="text-right tnum pr-4">{s.pessoas90}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </CardContent></Card>
      )}
      <p className="text-xs text-muted-foreground">Uso = perguntas feitas em cada sala nos últimos 90 dias. Leitura de {d.hoje}.</p>
    </div>
  );
}
