import { useCallback, useRef, useState } from 'react';

/**
 * Lock for a button that sends something: while the action runs, a second click does nothing (a double click would send twice).
 * `ocupado` drives `disabled`; the ref blocks the second click even before React re-renders.
 */
export function useTrava() {
  const ref = useRef(false);
  const [ocupado, setOcupado] = useState(false);
  const rodar = useCallback(async (acao: () => Promise<void>) => {
    if (ref.current) return;
    ref.current = true; setOcupado(true);
    try { await acao(); } finally { ref.current = false; setOcupado(false); }
  }, []);
  return { ocupado, rodar };
}
