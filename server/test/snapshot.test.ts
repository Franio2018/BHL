import { describe, expect, it } from 'vitest';
import keys from '../../testvectors/keys.json' with { type: 'json' };
import {
  MemoryBag, createEvent, decodeSnapshot, fromHex, ingest, keyPairFromSecret, shortIdHex, sosData, toHex, verifySnapshot,
} from '@iskra/core';
import { IskraNode } from '../src/node.ts';

const sk = (k: string) => fromHex((keys.keys as Record<string, string>)[k]!);
const nodeKey = keyPairFromSecret(sk('node'));
const trustedNodes = new Set([toHex(nodeKey.publicKey)]);
const T0 = 1765004440000;

describe('migawka na węźle (W-J1.6, część węzła)', () => {
  it('odpowiedź /api/sync ma podpisaną migawkę z acked; nowa po zmianie dziennika', async () => {
    let t = T0;
    const node = await IskraNode.create({ dbPath: ':memory:', key: nodeKey, clock: () => (t += 10) });
    const sos = createEvent({ secretKey: sk('residentA'), type: 'SOS', ts: T0, data: sosData() });
    const r1 = await node.sync([{ raw: sos.raw, hops: 1 }]);
    const v = verifySnapshot(r1.snap!, { trustedNodes, now: t });
    expect(v.ok).toBe(true);
    const s1 = decodeSnapshot(r1.snap!);
    expect(s1.view).toBe('resident');
    expect(s1.sos).toBeUndefined();
    expect(s1.acked!.map(toHex)).toEqual([shortIdHex(sos.id)]);

    const r2 = await node.sync([]);
    expect(toHex(r2.snap!)).toBe(toHex(r1.snap!)); // bez zmian: ta sama migawka

    const sos2 = createEvent({ secretKey: sk('residentB'), type: 'SOS', ts: T0, data: sosData() });
    const r3 = await node.sync([{ raw: sos2.raw }]);
    const s3 = decodeSnapshot(r3.snap!);
    expect(s3.gen).toBeGreaterThan(s1.gen);
    expect(s3.acked).toHaveLength(2);

    // telefon, który nie był przy węźle, czyści torbę po migawce przyniesionej przez mesh
    const phone = new MemoryBag();
    await ingest({ raw: sos.raw, via: 'mesh', hops: 2, now: t }, phone, { trustedNodes });
    expect(phone.acceptSnapshot(r3.snap!, { trustedNodes, now: t }).ok).toBe(true);
    expect(phone.get(sos.id)).toBeUndefined();
    expect(phone.acceptSnapshot(r1.snap!, { trustedNodes, now: t })).toMatchObject({ ok: false, reason: 'stale' });
    node.shutdown();
  });

  it('treść z funkcji snapshotContent (A3); widok staff z SOS', async () => {
    const node = await IskraNode.create({
      dbPath: ':memory:', key: nodeKey,
      snapshotContent: (events, view) => ({
        points: [],
        incidents: [{ n: events.length }],
        ...(view === 'staff' ? { sos: events.filter((e) => e.type === 'SOS').map((e) => ({ id: e.id })) } : {}),
      }),
    });
    const sos = createEvent({ secretKey: sk('residentA'), type: 'SOS', ts: Date.now(), data: sosData() });
    await node.sync([{ raw: sos.raw }]);
    const staff = decodeSnapshot(node.snapshot('staff'));
    expect(staff.view).toBe('staff');
    expect(staff.sos).toEqual([{ id: sos.id }]);
    expect(staff.incidents).toEqual([{ n: 2 }]); // SOS + NODE_ACK
    expect(decodeSnapshot(node.snapshot('resident')).sos).toBeUndefined();
    node.shutdown();
  });
});

describe('treść migawki z core/state (stateSnapshotContent)', () => {
  it('migawka ma potwierdzony incydent, więc telefon po merge() dalej go widzi na mapie', async () => {
    const { stateSnapshotContent } = await import('../src/node.ts');
    const { hazardData, toPos, merge, decodeWire } = await import('@iskra/core');
    let t = T0;
    const node = await IskraNode.create({
      dbPath: ':memory:', key: nodeKey, clock: () => (t += 10),
      snapshotContent: stateSnapshotContent({ trustedNodes }),
    });
    const h = createEvent({ secretKey: sk('residentA'), type: 'HAZARD', ts: T0, data: hazardData({ category: 'fire', pos: toPos(52.23, 21.01, 10, T0) }) });
    const r = await node.sync([{ raw: h.raw, hops: 1 }]);
    const snap = decodeSnapshot(r.snap!);
    expect(snap.incidents).toHaveLength(1);
    expect(snap.acked!.map(toHex)).toEqual([shortIdHex(h.id)]);

    // telefon: po NODE_ACK cudze zgłoszenie znika z torby; zostaje tylko migawka
    const withSnap = merge([snap], [], { trustedNodes });
    expect(withSnap.incidents).toHaveLength(1);
    // własne zgłoszenie zostaje w torbie (dostarczone) i nie dubluje się z migawką
    const both = merge([snap], [decodeWire(h.raw)], { trustedNodes });
    expect(both.incidents).toHaveLength(1);
    node.shutdown();
  });

  it('bez treści (stary węzeł): cudze potwierdzone zgłoszenie znika z mapy telefonu, co było błędem', async () => {
    const { hazardData, toPos, merge } = await import('@iskra/core');
    let t = T0;
    const node = await IskraNode.create({ dbPath: ':memory:', key: nodeKey, clock: () => (t += 10) });
    const h = createEvent({ secretKey: sk('residentA'), type: 'HAZARD', ts: T0, data: hazardData({ category: 'fire', pos: toPos(52.23, 21.01, 10, T0) }) });
    const snap = decodeSnapshot((await node.sync([{ raw: h.raw }])).snap!);
    expect(snap.incidents).toHaveLength(0);
    // cudze zgłoszenie po NODE_ACK nie jest już w torbie, a pusta migawka go nie zastępuje
    expect(merge([snap], [], { trustedNodes }).incidents).toHaveLength(0);
    node.shutdown();
  });
});
