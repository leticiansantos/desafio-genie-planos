import { describe, expect, it } from 'vitest';
import { aplicarIdioma, definirGlobais, t } from './index';

describe('textos com a banca da instalação', () => {
  it('uses the panel variant of a text only when the install has a panel', () => {
    aplicarIdioma('pt');
    definirGlobais({ pt: {}, en: {}, es: {} });
    expect(t('inicio.passo.treino')).toBe('Treinar o pitch com a banca');
    definirGlobais({ pt: { banca: 'Banca de Teste' }, en: { banca: 'Banca de Teste' }, es: { banca: 'Banca de Teste' } });
    expect(t('inicio.passo.treino')).toBe('Treinar o pitch no estilo de Banca de Teste');
    expect(t('pitch.treinoDesc')).toBe('Sem nota. Prepara você para o pitch no estilo de Banca de Teste, com feedback do que melhorar.');
    expect(t('pitch.eyebrow')).toBe('Pitch avaliado por IA, no app');
    definirGlobais({ pt: {}, en: {}, es: {} });
  });
});
