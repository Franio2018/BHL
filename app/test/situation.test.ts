import { describe, expect, it } from 'vitest';
import { createEvent, generateKeyPair, hazardData, type Pos } from '@iskra/core';
import { FakeMesh, memoryKV } from '../src/api/fake-mesh.ts';
import { confirmsExisting, meshBadge, persons, phoneIncidents } from '../src/situation.ts';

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
