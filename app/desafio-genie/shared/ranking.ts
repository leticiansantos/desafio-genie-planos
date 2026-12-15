/** Pitch ranking order: higher score first; on a tie, whoever reached that score first (earlier `em`); then email, so the order is stable. */
export type LinhaRanking = { email: string; nota: number; em: string };

const quando = (em: string): number => {
  const t = Date.parse(em);
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
};

export function ordenarRanking<T extends LinhaRanking>(linhas: readonly T[]): T[] {
  return [...linhas].sort((a, b) => {
    if (b.nota !== a.nota) return b.nota - a.nota;
    const ta = quando(a.em);
    const tb = quando(b.em);
    if (ta !== tb) return ta < tb ? -1 : 1;
    return a.email < b.email ? -1 : a.email > b.email ? 1 : 0;
  });
}

/** "dd/mm/yyyy hh:mm" in Brasília time (America/Sao_Paulo); empty when the date is invalid. */
export function dataHoraBrasilia(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

/** One line per person: her best score, and among equal scores the earliest. Then ranked with ordenarRanking. */
export function rankingDePitches<T extends LinhaRanking>(pitches: readonly T[]): T[] {
  const melhor = new Map<string, T>();
  for (const p of pitches) {
    const atual = melhor.get(p.email);
    if (!atual || ordenarRanking([atual, p])[0] === p) melhor.set(p.email, p);
  }
  return ordenarRanking([...melhor.values()]);
}
