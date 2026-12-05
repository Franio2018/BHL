import { describe, expect, it } from 'vitest';
import vectors from '../../testvectors/verify.json' with { type: 'json' };
import { fromHex, verify } from '../src/index.ts';

describe('verify.json: odrzucanie z powodem (W-30.1, N-01)', () => {
  for (const c of vectors.cases) {
    it(`${c.name} → ${c.expect}`, () => {
      const r = verify(fromHex(c.wire), c.now, { strict: 'strict' in c ? c.strict : false });
      expect(r.ok ? 'ok' : r.reason).toBe(c.expect);
    });
  }
});
