import { describe, expect, it, vi } from 'vitest';
import { repetirAteConseguir } from './retentar';

describe('repetirAteConseguir', () => {
  it('tries again until the database answers', async () => {
    let n = 0;
    const fn = vi.fn(() => { n += 1; return n < 3 ? Promise.reject(new Error('Lakebase acordando')) : Promise.resolve(); });
    const aoFalhar = vi.fn<(e: unknown, t: number) => void>();
    await expect(repetirAteConseguir(fn, [1, 1, 1, 1], aoFalhar)).resolves.toBe(true);
    expect(fn).toHaveBeenCalledTimes(3);
    expect(aoFalhar.mock.calls.map((c) => c[1])).toEqual([2, 3]);
  });
  it('gives up when the waits run out', async () => {
    const fn = vi.fn(() => Promise.reject(new Error('fora')));
    await expect(repetirAteConseguir(fn, [1, 1], () => {})).resolves.toBe(false);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
