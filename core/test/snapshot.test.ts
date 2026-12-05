import { describe, expect, it } from 'vitest';
import vectors from '../../testvectors/snapshot.json' with { type: 'json' };
import keys from '../../testvectors/keys.json' with { type: 'json' };
import {
  MemoryBag, SNAPSHOT_MAX, SnapshotTooLarge, createEvent, dataFromVectorJson, decodeSnapshot, fromHex, ingest,
  keyPairFromSecret, shortId, signSnapshot, sosData, toHex, verifySnapshot, type SnapshotContent,
} from '../src/index.ts';

const sk = (k: string) => fromHex((keys.keys as Record<string, string>)[k]!);
const nodeKp = keyPairFromSecret(sk('node'));
const trustedNodes = new Set(vectors.trustedNodes);

describe('snapshot.json: koperta migawki (W-J1.6)', () => {
  it('podpis jest deterministyczny', () => {
    const content = dataFromVectorJson(vectors.content) as SnapshotContent;
    expect(toHex(signSnapshot(content, nodeKp, vectors.gen))).toBe(vectors.signed);
    expect(decodeSnapshot(fromHex(vectors.signed)).id).toBe(vectors.id);
  });

  for (const c of vectors.cases) {
    it(`${c.name} → ${c.expect}`, () => {
      const r = verifySnapshot(fromHex(c.raw), { trustedNodes, now: vectors.now, currentGen: 'currentGen' in c ? c.currentGen : undefined });
      expect(r.ok ? 'ok' : r.reason).toBe(c.expect);
    });
  }
});

describe('migawka', () => {
  it('widok resident nie może mieć listy SOS', () => {
    expect(() => signSnapshot({ view: 'resident', points: [], incidents: [], sos: [] }, nodeKp, 1)).toThrow(/SOS/);
    const staff = decodeSnapshot(signSnapshot({ view: 'staff', points: [], incidents: [], sos: [{ id: 'x' }] }, nodeKp, 1));
    expect(staff.sos).toEqual([{ id: 'x' }]);
  });

  it('ponad 24 KB → SnapshotTooLarge', () => {
    const big = Array.from({ length: 400 }, (_, i) => ({ id: 'ab'.repeat(32), name: `punkt ${i}`, note: 'x'.repeat(40) }));
    expect(() => signSnapshot({ view: 'resident', points: big, incidents: [] }, nodeKp, 1)).toThrow(SnapshotTooLarge);
    expect(SNAPSHOT_MAX).toBe(24 * 1024);
  });

  it('telefon: najnowsza migawka węzła wygrywa, acked czyści torbę', async () => {
    const now = vectors.now;
    const bag = new MemoryBag();
    const sos = createEvent({ secretKey: sk('residentB'), type: 'SOS', ts: now, data: sosData() });
    await ingest({ raw: sos.raw, via: 'mesh', hops: 1, now }, bag, { trustedNodes });
    const older = signSnapshot({ view: 'resident', points: [], incidents: [] }, nodeKp, now - 10);
    const newer = signSnapshot({ view: 'resident', points: [], incidents: [], acked: [shortId(sos.id)] }, nodeKp, now);
    expect(bag.acceptSnapshot(newer, { trustedNodes, now }).ok).toBe(true);
    expect(bag.acceptSnapshot(older, { trustedNodes, now })).toMatchObject({ ok: false, reason: 'stale' });
    expect(bag.get(sos.id)).toBeUndefined();
    expect(bag.hasTombstone(toHex(shortId(sos.id)))).toBe(true);
  });
});
