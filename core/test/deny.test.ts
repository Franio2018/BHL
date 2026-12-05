import { describe, expect, it } from 'vitest';
import vectors from '../../testvectors/deny.json' with { type: 'json' };
import { decodeWire, fromHex, verify } from '../src/index.ts';

// deny.json jest wektorem dla incidents() z core/src/state (A3). Tu: spójność samego wektora.
describe('deny.json (W-07.2, W-27.2)', () => {
  for (const c of vectors.cases) {
    it(c.name, () => {
      const evs = c.events.map((e) => decodeWire(fromHex(e.wire)));
      for (const e of evs) expect(verify(e.raw, e.ts, { strict: true }).ok).toBe(true);
      if (!c.expect) return expect('open' in c).toBe(true);
      const reporters = new Set(evs.filter((e) => e.type === 'HAZARD').map((e) => e.author));
      const deniers = new Set(evs.filter((e) => e.type === 'DENY').map((e) => e.author));
      expect(reporters.size).toBe(c.expect.reports);
      const score = reporters.size - deniers.size;
      expect(score).toBe(c.expect.score);
      expect(score >= 2 ? 'verified' : score > 0 ? 'uncertain' : 'false_alarm').toBe(c.expect.label);
    });
  }
});
