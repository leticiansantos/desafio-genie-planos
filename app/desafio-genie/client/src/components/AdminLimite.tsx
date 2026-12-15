import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { Button, Card, CardContent, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@databricks/appkit-ui/react';
import { getJson } from '../api';
import { useIdioma } from '../i18n';

const LimiteSchema = z.object({
  dia: z.string(),
  pessoas: z.array(z.object({ email: z.string(), nome: z.string(), area: z.string(), enviadas: z.number(), bloqueadas: z.number() })),
});

/** Ambassadors: who reached the daily question limit today (the attempts refused), in the Uso do Genie tab. */
export function AdminLimite() {
  const { t } = useIdioma();
  const [d, setD] = useState<z.infer<typeof LimiteSchema> | null>(null);
  const [erro, setErro] = useState(false);
  const carregar = useCallback(() => {
    getJson('/api/admin/limite-hoje', LimiteSchema).then((x) => { setD(x); setErro(false); }).catch(() => setErro(true));
  }, []);
  useEffect(carregar, [carregar]);
  return (
    <Card className="shadow-none py-0 gap-0"><CardContent className="p-4 space-y-3">
      <div>
        <h2 className="font-medium">{t('jornada.limiteAdm.titulo')}</h2>
        <p className="text-xs text-muted-foreground">{t('jornada.limiteAdm.ajuda')}</p>
      </div>
      {erro ? (
        <p role="alert" className="flex flex-wrap items-center gap-2 text-sm text-[var(--bad)]">{t('jornada.limiteAdm.erro')}
          <Button size="sm" variant="outline" className="h-7" onClick={carregar}>{t('jornada.limiteAdm.tentar')}</Button></p>
      ) : !d ? <Skeleton className="h-16 w-full" /> : d.pessoas.length === 0 ? (
        <p className="py-3 text-sm text-muted-foreground">{t('jornada.limiteAdm.ninguem')}</p>
      ) : (
        <Table>
          <TableHeader><TableRow>
            <TableHead className="pl-1">{t('jornada.limiteAdm.pessoa')}</TableHead><TableHead>{t('jornada.limiteAdm.area')}</TableHead>
            <TableHead className="text-right">{t('jornada.limiteAdm.enviadas')}</TableHead><TableHead className="text-right">{t('jornada.limiteAdm.recusadas')}</TableHead>
          </TableRow></TableHeader>
          <TableBody>{d.pessoas.map((p) => (
            <TableRow key={p.email}>
              <TableCell className="pl-1"><div className="font-medium">{p.nome}</div><div className="text-xs text-muted-foreground">{p.email}</div></TableCell>
              <TableCell className="text-muted-foreground">{p.area}</TableCell>
              <TableCell className="text-right tnum">{p.enviadas}</TableCell>
              <TableCell className="text-right tnum">{p.bloqueadas}</TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
      )}
    </CardContent></Card>
  );
}
