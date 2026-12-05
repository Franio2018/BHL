import { describe, expect, it } from 'vitest';
import { createEvent, fromHex, generateKeyPair, hazardData, toHex, type Pos } from '@iskra/core';
import { FakeMesh, memoryKV } from '../src/api/fake-mesh.ts';
import { confirmsExisting, meshBadge, networkBar, persons, phoneIncidents } from '../src/situation.ts';

const trusted = new Set<string>();
const T0 = 1_800_000_000_000;
const pos = (m: number, ts: number): Pos => ({ lat: 52_218_500 + Math.round(m / 0.11132), lon: 20_990_010, acc: 10, fixTs: ts });

async function phoneWithNeighborReport(hops: number) {
  let now = T0;
  const b = new FakeMesh({ kv: memoryKV(), trustedNodes: trusted, clock: () => now });
  const a = generateKeyPair();
  const e = createEvent({ secretKey: a.secretKey, publicKey: a.publicKey, type: 'HAZARD', ts: T0, data: hazardData({ category: 'accident', pos: pos(0, T0) }) });
  await b.receive(e.raw, 'mesh', hops);
  now += 60_000;
  return { b, setNow: (t: number) => (now = t) };
}

describe('potwierdzenie drugim zgłoszeniem (W-07.1)', () => {
  it('B ma zgłoszenie A; B zgłasza to samo ≤ 200 m dalej → „już zgłoszono (2 osoby)”', async () => {
    const { b } = await phoneWithNeighborReport(1);
    const { id } = await b.publish({ type: 'HAZARD', data: hazardData({ category: 'accident', pos: pos(120, T0 + 60_000) }) });
    expect(confirmsExisting(phoneIncidents(await b.bag(), trusted), id)).toBe(2);
    expect(persons(2)).toBe('2 osoby');
  });

  it('inna kategoria albo za daleko → bez komunikatu', async () => {
    const { b } = await phoneWithNeighborReport(1);
    const fire = await b.publish({ type: 'HAZARD', data: hazardData({ category: 'fire', pos: pos(0, T0 + 60_000) }) });
    const far = await b.publish({ type: 'HAZARD', data: hazardData({ category: 'accident', pos: pos(400, T0 + 60_000) }) });
    const list = phoneIncidents(await b.bag(), trusted);
    expect(confirmsExisting(list, fire.id)).toBeUndefined();
    expect(confirmsExisting(list, far.id)).toBeUndefined();
  });
});

describe('pasek sieci (W-25.1)', () => {
  const base = { mode: 'active' as const, peersNearby: 0, carrying: 0, carryingSos: 0, node: { reachable: false } };

  it('teksty z INTERFEJS.md, pkt 6', () => {
    expect(networkBar({ ...base, node: { reachable: true } }, T0)).toBe('🌐 połączono ze sztabem · wszystko dostarczone');
    expect(networkBar({ ...base, peersNearby: 3, carrying: 5, carryingSos: 1, node: { reachable: false, lastAckAt: T0 - 14 * 60_000 } }, T0))
      .toBe('📡 3 telefony obok · niosę 5 (1 SOS) · sztab: 14 min temu');
    expect(networkBar({ ...base, carrying: 5, node: { reachable: false, lastAckAt: T0 - 2 * 3_600_000 } }, T0))
      .toBe('📡 nikogo w pobliżu · niosę 5 · sztab: 2 h temu');
    expect(networkBar({ ...base, mode: 'saver' }, T0)).toBe('🔋 tryb oszczędny · szukam rzadziej');
    expect(networkBar({ ...base, peersNearby: 1 }, T0)).toBe('📡 1 telefon obok · niosę 0 · sztab: jeszcze bez kontaktu');
  });

  it('liczby zgadzają się ze stanem atrapy: sąsiad, niesione SOS, NODE_ACK', async () => {
    let now = T0;
    const node = generateKeyPair();
    const b = new FakeMesh({ kv: memoryKV(), trustedNodes: new Set([toHex(node.publicKey)]), clock: () => now });
    const a = generateKeyPair();
    const sos = createEvent({ secretKey: a.secretKey, publicKey: a.publicKey, type: 'SOS', ts: T0, data: { noLocation: true } });
    b.setPeers(2);
    await b.receive(sos.raw, 'mesh', 1);
    expect(networkBar(await b.status(), now)).toBe('📡 2 telefony obok · niosę 1 (1 SOS) · sztab: jeszcze bez kontaktu');
    const ack = createEvent({ secretKey: node.secretKey, publicKey: node.publicKey, type: 'NODE_ACK', ts: T0, data: { ids: [fromHex(sos.id.slice(0, 16))] } });
    await b.receive(ack.raw, 'mesh', 1);
    now += 3 * 60_000;
    expect(networkBar(await b.status(), now)).toBe('📡 2 telefony obok · niosę 0 · sztab: 3 min temu');
  });
});

describe('znaczek z sieci telefonów (W-12.2)', () => {
  it('zgłoszenie z A widoczne na B ma „📡 … 1 przeskok”; własne bez znaczka', async () => {
    const { b } = await phoneWithNeighborReport(1);
    await b.publish({ type: 'HAZARD', data: hazardData({ category: 'flood', pos: pos(0, T0 + 60_000) }) });
    const list = phoneIncidents(await b.bag(), trusted);
    const foreign = list.find((i) => i.category === 'accident')!;
    const mine = list.find((i) => i.category === 'flood')!;
    expect(foreign.fromMesh).toBe(true);
    expect(meshBadge(foreign.foreignHops!)).toBe('📡 z sieci telefonów, 1 przeskok');
    expect(mine.fromMesh).toBe(false);
    expect(mine.mine).toBe(true);
  });

  it('odmiana przeskoków', () => {
    expect(meshBadge(3)).toBe('📡 z sieci telefonów, 3 przeskoki');
    expect(meshBadge(5)).toBe('📡 z sieci telefonów, 5 przeskoków');
  });
});
