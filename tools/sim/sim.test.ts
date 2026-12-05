import { describe, expect, it } from 'vitest';
import { simulate, curve } from './sim.ts';

describe('symulator (W-37.8)', () => {
  it('30 telefonów w pokoju: zgłoszenie dociera do wszystkich, bez duplikatów w torbach', async () => {
    const r = await simulate({ params: { phones: 30 }, seed: 7 });
    expect(r.reachedAt.every((x) => x !== null)).toBe(true);
    expect(r.duplicatesInBags).toBe(false);
    expect(r.allReachedMs).toBeLessThan(r.params.horizonMs);
    const c = curve(r);
    expect(c[0]).toBe(1);
    expect(c.at(-1)).toBe(30);
    expect([...c].sort((a, b) => a - b)).toEqual(c); // krzywa nie maleje
  }, 30_000);

  it('ten sam seed → ten sam wynik', async () => {
    const a = await simulate({ params: { phones: 10 }, seed: 3 });
    const b = await simulate({ params: { phones: 10 }, seed: 3 });
    expect(a.reachedAt).toEqual(b.reachedAt);
    expect(a.frames).toBe(b.frames);
  }, 30_000);
});
