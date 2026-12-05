// Migawki `resident` i `staff` na prawdziwym węźle A1 z treścią z core (W-17.6, W-52.1).
import { describe, expect, it } from 'vitest';
import {
  createEvent, decodeSnapshot, findAuthorKey, fromHex, generateKeyPair, SNAPSHOT_MAX, snapshotContent,
  toHex, verifySnapshot, type KeyPair, type Pos, type SnapshotSos,
} from '@iskra/core';
import { IskraNode } from '../../server/src/node.ts';

const T0 = 1_800_000_000_000;
const at = (north: number, east: number): Pos => ({ lat: 52_218_500 + Math.round(north / 0.11132), lon: 20_990_010 + Math.round(east / 0.0683), acc: 12, fixTs: T0 });

async function node(nSos: number, nHazard: number) {
  let now = T0;
  const key = generateKeyPair();
  const seedKey = generateKeyPair();
  const trusted = new Set([toHex(key.publicKey)]);
  const team = createEvent({ secretKey: seedKey.secretKey, publicKey: seedKey.publicKey, type: 'TEAM', ts: T0 - 3_600_000, data: { name: 'OSP Ekipa 1' } });
  const n = await IskraNode.create({
    dbPath: ':memory:', key, seed: [team.raw], clock: () => now, limits: false,
    snapshotContent: (events, view) => snapshotContent(events, view, { trustedNodes: trusted, seedAuthors: new Set([toHex(seedKey.publicKey)]) }),
  });
  const sosAuthors: KeyPair[] = [];
  const sosPos: Pos[] = [];
  const items = [];
  for (let i = 0; i < nSos; i++) {
    const k = generateKeyPair();
    sosAuthors.push(k);
    const pos = at(i * 250 + 17, 3000 + i * 13);
    sosPos.push(pos);
    items.push({ raw: createEvent({ secretKey: k.secretKey, publicKey: k.publicKey, type: 'SOS', ts: T0 + i, data: { pos, battery: 40 } }).raw, hops: 1 });
  }
  for (let i = 0; i < nHazard; i++) {
    // część zgłoszeń od autorów SOS: ich klucze też nie mogą trafić do resident
    const k = i < sosAuthors.length ? sosAuthors[i]! : generateKeyPair();
    items.push({ raw: createEvent({ secretKey: k.secretKey, publicKey: k.publicKey, type: 'HAZARD', ts: T0 + 1000 + i, data: { category: 'collapse', pos: at(i * 400, 0) } }).raw, hops: 0 });
  }
  now += 60_000;
  await n.sync(items);
  return { n, trusted, sosAuthors, sosPos, team, tick: (ms: number) => (now += ms) };
}

describe('migawki resident i staff na węźle (W-17.6, W-52.1)', () => {
  it('obie ≤ 24 KB, podpis weryfikuje się kluczem węzła', async () => {
    const s = await node(5, 8);
    for (const view of ['resident', 'staff'] as const) {
      const raw = s.n.snapshot(view);
      expect(raw.length).toBeLessThanOrEqual(SNAPSHOT_MAX);
      const v = verifySnapshot(raw, { trustedNodes: s.trusted, now: Date.now() + 10 ** 12 });
      expect(v.ok).toBe(true);
      expect(verifySnapshot(raw, { trustedNodes: new Set([toHex(generateKeyPair().publicKey)]), now: T0 + 60_000 }).ok).toBe(false);
    }
  });

  it('resident: bez SOS, bez kluczy autorów i bez dokładnych pozycji cudzych SOS', async () => {
    const s = await node(5, 8);
    const snap = decodeSnapshot(s.n.snapshot('resident'));
    expect(snap.sos).toBeUndefined();
    expect(snap.incidents).toHaveLength(8);
    const content = { points: snap.points, incidents: snap.incidents };
    expect(findAuthorKey(content, new Set(s.sosAuthors.map((k) => toHex(k.publicKey))))).toBeNull();
    const text = JSON.stringify(content);
    for (const p of s.sosPos) {
      expect(text).not.toContain(String(p.lat));
      expect(text).not.toContain(String(p.lon));
    }
  });

  it('staff: pełna lista aktywnych SOS z pozycją, baterią i przydziałem; bez kluczy autorów', async () => {
    const s = await node(40, 8);
    const snap = decodeSnapshot(s.n.snapshot('staff'));
    const sos = snap.sos as SnapshotSos[];
    expect(sos).toHaveLength(40);
    expect(sos.every((x) => x.pos && x.battery === 40 && x.status === 'received')).toBe(true);
    expect(findAuthorKey(snap, new Set(s.sosAuthors.map((k) => toHex(k.publicKey))))).toBeNull();
    expect(snap.raw.length).toBeLessThanOrEqual(SNAPSHOT_MAX);
  });

  it('po „Wyślij pomoc” migawka staff (nowy gen) ma przydział ekipy', async () => {
    const s = await node(1, 0);
    const before = decodeSnapshot(s.n.snapshot('staff'));
    const id = (before.sos as SnapshotSos[])[0]!.id;
    s.tick(60_000);
    await s.n.assign({ ref: id, team: s.team.id });
    const after = decodeSnapshot(s.n.snapshot('staff'));
    expect(after.gen).toBeGreaterThan(before.gen);
    expect((after.sos as SnapshotSos[])[0]).toMatchObject({ status: 'assigned', assigned: { teamName: 'OSP Ekipa 1' } });
    expect(fromHex(id)).toHaveLength(32);
  });
});
