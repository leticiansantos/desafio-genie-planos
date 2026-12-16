import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { Button, Card, CardContent, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@databricks/appkit-ui/react';
import { Download } from 'lucide-react';
import { getJson } from '../api';
import { Kpi, LoadError, PersonMark } from './ui';

const GanhosSchema = z.object({
  casos: z.array(z.object({
    email: z.string(), nome: z.string(), area: z.string(), tema: z.string(), indicador: z.string(), unidade: z.string(),
    linhaBase: z.number().nullable(), meta: z.number().nullable(), validador: z.string(),
    ganhoValor: z.number().nullable(), ganhoUnidade: z.string(), ganhoBase: z.string(),
    status: z.enum(['validado', 'estimado', 'sem_estimativa']), validadoEm: z.string().nullable(), validadoPor: z.string().nullable(),
  })),
  areas: z.array(z.object({ area: z.string(), casos: z.number(), comLinhaBase: z.number(), validados: z.number() })),
  total: z.object({ casos: z.number(), comLinhaBase: z.number(), validados: z.number() }),
});

const UNIDADE: Record<string, string> = { horas_semana: 'horas/semana', percentual: '%', outra: 'outra' };
const numero = (v: number | null) => (v === null ? '-' : v.toLocaleString('pt-BR', { maximumFractionDigits: 2 }));
/** Number with its unit ("6 horas/semana"). */
const comUnidade = (v: number | null, unidade: string) => (v === null ? '-' : `${numero(v)} ${UNIDADE[unidade] ?? unidade}`.trim());

/**
 * Ganhos (ambassadors): the measured gain of each Genie Pitch case, in the unit of its indicator. The estimate comes from the
 * latest evaluated pitch; the gains are not converted to money.
 */
export function AdminGanhos() {
  const [d, setD] = useState<z.infer<typeof GanhosSchema> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const load = useCallback(() => {
    getJson('/api/admin/ganhos', GanhosSchema).then((x) => { setD(x); setErro(null); }).catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(load, [load]);

  if (erro) return <LoadError what={`Não foi possível carregar os ganhos (${erro}).`} onRetry={load} />;
  if (!d) return <div className="space-y-3"><Skeleton className="h-24 w-full" /><Skeleton className="h-64 w-full" /></div>;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        O ganho vem do resumo do último pitch avaliado de cada pessoa, comparado com a linha de base e a meta da inscrição.
        Cada ganho fica na unidade do seu indicador (horas por semana, percentual ou outra).
      </p>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-3">
        <Kpi accent label="Casos" value={String(d.total.casos)} note="inscritos no Genie Pitch" />
        <Kpi label="Com linha de base" value={String(d.total.comLinhaBase)} note="com o número de hoje" />
        <Kpi label="Ganhos validados" value={String(d.total.validados)} note="confirmados pelo embaixador" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg">Por área</h2>
        <Button size="sm" variant="outline" asChild><a href="/api/admin/ganhos.csv"><Download className="size-4" />Baixar CSV dos casos</a></Button>
      </div>
      {d.areas.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma inscrição no Genie Pitch ainda. Os casos aparecem aqui quando as pessoas se inscrevem.</p> : (
        <Card className="shadow-none py-0"><CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader><TableRow>
              <TableHead className="pl-4">Área</TableHead><TableHead className="text-right">Casos</TableHead>
              <TableHead className="text-right">Com base</TableHead><TableHead className="pr-4 text-right">Validados</TableHead>
            </TableRow></TableHeader>
            <TableBody>{d.areas.map((a) => (
              <TableRow key={a.area}>
                <TableCell className="pl-4 font-medium">{a.area}</TableCell>
                <TableCell className="text-right tnum">{a.casos}</TableCell>
                <TableCell className="text-right tnum">{a.comLinhaBase}</TableCell>
                <TableCell className="pr-4 text-right tnum">{a.validados}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </CardContent></Card>
      )}

      <h2 className="font-display text-lg">Casos</h2>
      {d.casos.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">Nenhum caso ainda.</p> : (
        <Card className="shadow-none py-0"><CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader><TableRow>
              <TableHead className="pl-4">Pessoa</TableHead><TableHead>Tema</TableHead><TableHead>Indicador</TableHead>
              <TableHead className="text-right">Linha de base</TableHead><TableHead className="text-right">Meta</TableHead>
              <TableHead className="pr-4">Ganho estimado</TableHead>
            </TableRow></TableHeader>
            <TableBody>{d.casos.map((c) => (
              <TableRow key={c.email}>
                <TableCell className="pl-4"><div className="flex items-center gap-2"><PersonMark name={c.nome} size={26} /><div><div className="font-medium">{c.nome}</div><div className="text-xs text-muted-foreground">{c.area}</div></div></div></TableCell>
                <TableCell className="max-w-48 truncate">{c.tema}</TableCell>
                <TableCell className="max-w-48 truncate">{c.indicador || <span className="text-xs text-muted-foreground">sem indicador</span>}{c.unidade && <div className="text-xs text-muted-foreground">{UNIDADE[c.unidade] ?? c.unidade}</div>}</TableCell>
                <TableCell className="text-right tnum">{comUnidade(c.linhaBase, c.unidade)}</TableCell>
                <TableCell className="text-right tnum">{comUnidade(c.meta, c.unidade)}</TableCell>
                <TableCell className="max-w-56 pr-4">{c.ganhoValor === null ? <span className="text-xs text-muted-foreground">sem pitch avaliado com resumo</span>
                  : <><span className="tnum">{comUnidade(c.ganhoValor, c.ganhoUnidade)}</span>{c.ganhoBase && <div className="text-xs text-muted-foreground truncate">{c.ganhoBase}</div>}</>}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </CardContent></Card>
      )}
    </div>
  );
}
