/**
 * Runs `fn` again after each wait until it succeeds. Resolves true on the first success, false when the waits run out.
 * Used for the app database on start: one failed attempt (Lakebase waking up, a timeout) must not leave the app down until a restart.
 */
export async function repetirAteConseguir(fn: () => Promise<void>, esperas: number[], aoFalhar: (e: unknown, tentativa: number) => void): Promise<boolean> {
  for (const [i, espera] of esperas.entries()) {
    await new Promise<void>((ok) => { setTimeout(ok, espera).unref?.(); });
    try { await fn(); return true; } catch (e) { aoFalhar(e, i + 2); }
  }
  return false;
}
