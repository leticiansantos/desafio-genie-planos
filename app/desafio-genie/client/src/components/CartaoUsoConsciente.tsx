import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { z } from 'zod';
import { Button, Card, CardContent } from '@databricks/appkit-ui/react';
import { Gauge } from 'lucide-react';
import { getJson, hojeParam } from '../api';
import { formatarCusto } from '../lib/custo';
import { useIdioma } from '../i18n';

const UsoSchema = z.object({
  mediaMes: z.number().nullable(), moeda: z.enum(['USD', 'BRL']), cambio: z.number(), custoVisivel: z.boolean(),
  limitePerguntasDia: z.number(), limiteAplica: z.boolean(),
});

/**
 * "Uso consciente" on the home page: the average cost of a question this month (only when cost is visible to the person),
 * the charging reminder, the daily limit when it applies, three tips for good questions and the link to "Minhas perguntas".
 * A failed read shows an error with a retry, never a false "no cost".
 */
export function CartaoUsoConsciente() {
  const { t } = useIdioma();
  const [u, setU] = useState<z.infer<typeof UsoSchema> | null>(null);
  const [erro, setErro] = useState(false);
  const carregar = useCallback(() => {
    getJson('/api/uso-consciente' + hojeParam(), UsoSchema).then((x) => { setU(x); setErro(false); }).catch(() => setErro(true));
  }, []);
  useEffect(carregar, [carregar]);
  return (
    <Card className="py-0 gap-0 shadow-none"><CardContent className="px-5 py-4 space-y-4 text-sm">
      <h2 className="flex items-center gap-2 font-medium"><Gauge className="size-4 text-[var(--brand)]" aria-hidden />{t('jornada.usoConsciente.titulo')}</h2>
      {erro ? (
        <p role="alert" className="flex flex-wrap items-center gap-2 text-[var(--bad)]">{t('jornada.usoConsciente.erro')}
          <Button size="sm" variant="outline" className="h-7" onClick={carregar}>{t('jornada.usoConsciente.tentar')}</Button></p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {u?.custoVisivel && u.mediaMes !== null && (
            <div className="rounded-md bg-muted/50 p-3 space-y-1">
              <div className="text-xs text-muted-foreground">{t('jornada.usoConsciente.custoMedio')}</div>
              <div className="text-xl font-semibold tnum">{formatarCusto(u.mediaMes, u)}</div>
            </div>
          )}
          <p className="text-muted-foreground leading-snug">{t('jornada.usoConsciente.armazem')}</p>
        </div>
      )}
      {u?.limiteAplica && <p className="text-muted-foreground">{t('jornada.usoConsciente.limite', { n: u.limitePerguntasDia })}</p>}
      <div className="space-y-1">
        <div className="font-medium">{t('jornada.usoConsciente.dicas')}</div>
        <ol className="list-decimal pl-5 space-y-0.5 text-muted-foreground">
          <li>{t('jornada.usoConsciente.d1')}</li><li>{t('jornada.usoConsciente.d2')}</li><li>{t('jornada.usoConsciente.d3')}</li>
        </ol>
      </div>
      <Link to={'/minhas-perguntas' + hojeParam()} className="text-[var(--brand)] hover:underline">{t('jornada.usoConsciente.minhas')}</Link>
    </CardContent></Card>
  );
}
