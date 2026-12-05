import { describe, expect, it } from 'vitest';
import { advertise, findNodes } from '../src/mdns.ts';

describe('mDNS _iskra._tcp (W-17.5, część węzła)', () => {
  it('węzeł ogłasza się z kluczem publicznym w TXT i da się go znaleźć', async () => {
    const publicKey = 'ab'.repeat(32);
    const ad = advertise({ port: 50801, publicKey });
    try {
      const deadline = Date.now() + 8000;
      let hit;
      while (!hit && Date.now() < deadline) {
        hit = (await findNodes(1500)).find((n) => n.node === publicKey);
      }
      expect(hit).toMatchObject({ port: 50801, node: publicKey });
    } finally {
      await ad.stop();
    }
  }, 15_000);
});
