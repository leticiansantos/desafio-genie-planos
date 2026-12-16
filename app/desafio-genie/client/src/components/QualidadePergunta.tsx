import { useState } from 'react';
import { Button } from '@databricks/appkit-ui/react';
import { avaliarPergunta, resumoAvaliacao } from '../../../shared/qualidadePergunta';
import { useMe } from '../lib/me';
import { NotaPontos } from './BoasPerguntas';
import { versaoMelhor } from '../lib/boasPerguntas';
import { useIdioma } from '../i18n';

/** "Esta pergunta" strip: the quality score of the latest answer, computed from the question text, with tips on demand. */
export function QualidadePergunta({ pergunta, onMelhorar }: { pergunta: string; onMelhorar: (t: string) => void }) {
  const { t, idioma } = useIdioma();
  const { me } = useMe();
  const [aberto, setAberto] = useState(false);
  const a = avaliarPergunta(pergunta, idioma);
  if (!a.aplicavel) return null;
  const melhorar = () => onMelhorar(versaoMelhor(pergunta, a, me?.operacao.boasPerguntas ?? [], me?.operacao.perguntaExemplo ?? ''));

  // One line by default, so the answer keeps the room in the chat; details on demand.
  return (
    <div className="mx-3 mb-2 rounded-md border border-dashed bg-muted/40 px-3 py-1 text-xs" aria-live="polite">
      <div className="flex flex-wrap items-center gap-x-2 leading-5">
        <span className="font-medium">{t('chat.ultimaPergunta')}</span>
        <span className="max-w-[14rem] truncate text-muted-foreground" title={pergunta}>“{pergunta}”</span>
        <span className="inline-flex items-center gap-1">{t('chat.qualidade')} <NotaPontos nota={a.nota} /></span>
        {a.nota < 4 && <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={melhorar}>{t('chat.verMelhor')}</Button>}
        <Button variant="link" size="sm" className="ml-auto h-auto p-0 text-xs text-muted-foreground" aria-expanded={aberto} onClick={() => setAberto((x) => !x)}>
          {aberto ? t('chat.fechar') : t('chat.detalhes')}
        </Button>
      </div>
      {aberto && <div className="mt-1 border-t pt-1 leading-5 text-foreground">{resumoAvaliacao(a, idioma)}</div>}
    </div>
  );
}
