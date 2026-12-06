import { describe, expect, it } from 'vitest';
import { createEvent, fromHex, generateKeyPair, hazardData, sosList, toHex, type Pos } from '@iskra/core';
import { FakeMesh, memoryKV } from '../src/api/fake-mesh.ts';
import { channelRows, confirmsExisting, dictatePosition, meshBadge, myReports, networkBar, persons, waitingMine, waitingText, phoneIncidents, relayedText, statusText } from '../src/situation.ts';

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
  const base = { mode: 'active' as const, peersNearby: 0, node: { reachable: false } };

  it('teksty z INTERFEJS.md, pkt 6', () => {
    expect(networkBar({ ...base, node: { reachable: true } }, T0)).toBe('🌐 połączono ze sztabem · wszystko dostarczone');
    expect(networkBar({ ...base, node: { reachable: true } }, T0, { sos: 1, reports: 0 })).toBe('🌐 połączono ze sztabem · wysyłam 1 SOS');
    expect(networkBar({ ...base, peersNearby: 3, node: { reachable: false, lastAckAt: T0 - 14 * 60_000 } }, T0, { sos: 1, reports: 0 }))
      .toBe('📡 3 telefony obok · czeka na sztab: 1 SOS · sztab: 14 min temu');
    expect(networkBar({ ...base, node: { reachable: false, lastAckAt: T0 - 2 * 3_600_000 } }, T0))
      .toBe('📡 nikogo w pobliżu · sztab: 2 h temu');
    expect(networkBar({ ...base, mode: 'saver' }, T0)).toBe('🔋 tryb oszczędny · szukam rzadziej');
    expect(networkBar({ ...base, peersNearby: 1 }, T0, { sos: 0, reports: 2 })).toBe('📡 1 telefon obok · czeka na sztab: 2 zgłoszenia · sztab: jeszcze bez kontaktu');
    expect(waitingText({ sos: 1, reports: 5 })).toBe('1 SOS i 5 zgłoszeń');
  });

  it('liczy tylko moje SOS i zgłoszenia: bez ankiety, cudzych i czasu na „Cofnij”', async () => {
    let now = T0;
    const node = generateKeyPair();
    const b = new FakeMesh({ kv: memoryKV(), trustedNodes: new Set([toHex(node.publicKey)]), clock: () => now });
    const a = generateKeyPair();
    const foreign = createEvent({ secretKey: a.secretKey, publicKey: a.publicKey, type: 'SOS', ts: T0, data: { noLocation: true } });
    b.setPeers(2);
    await b.receive(foreign.raw, 'mesh', 1); // cudze SOS: niosę je dla innych, ale nie „czeka na sztab”
    const mine = await b.publish({ type: 'SOS', data: { noLocation: true } });
    expect(waitingMine(await b.bag(), now)).toEqual({ sos: 0, reports: 0 }); // jeszcze można cofnąć
    now += 10_000;
    await b.publish({ type: 'SURVEY', data: { ref: fromHex(mine.id), people: 1 } });
    expect(networkBar(await b.status(), now, waitingMine(await b.bag(), now))).toBe('📡 2 telefony obok · czeka na sztab: 1 SOS · sztab: jeszcze bez kontaktu');
    const ack = createEvent({ secretKey: node.secretKey, publicKey: node.publicKey, type: 'NODE_ACK', ts: now, data: { ids: [fromHex(mine.id.slice(0, 16))] } });
    await b.receive(ack.raw, 'mesh', 1);
    now += 3 * 60_000;
    expect(networkBar(await b.status(), now, waitingMine(await b.bag(), now))).toBe('📡 2 telefony obok · sztab: 3 min temu');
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

describe('ekran SOS (W-05.7, W-05.9, W-06.7, W-49.1)', () => {
  it('pozycja dla 112: 5 miejsc, półkule, ±m, wiek; bez fixu nic', () => {
    expect(dictatePosition({ lat: 52.218512, lon: 20.990013, accuracy: 7.6, ts: T0 }, T0 + 10_000)).toEqual({
      lat: '52.21851 N', lon: '20.99001 E', acc: '±8 m', age: 'aktualna',
    });
    expect(dictatePosition({ lat: -1.5, lon: -0.25, accuracy: 30, ts: T0 }, T0 + 5 * 60_000)).toMatchObject({ lat: '1.50000 S', lon: '0.25000 W', age: 'sprzed 5 min' });
    expect(dictatePosition(undefined, T0)).toBeUndefined();
  });

  it('stany kanałów: szukam → przekazano → wysyłam → potwierdzone; LoRa bez modułu nieaktywna', () => {
    const st = (peers: number, reachable: boolean) => ({
      peersNearby: peers,
      node: { reachable },
      links: [
        { name: 'mesh' as const, state: peers > 0 ? ('working' as const) : ('idle' as const) },
        { name: 'node' as const, state: reachable ? ('working' as const) : ('idle' as const) },
      ],
    });
    const row = (s: ReturnType<typeof st>, item: Parameters<typeof channelRows>[1], n: string) => channelRows(s, item).find((r) => r.name === n)!;
    expect(row(st(0, false), {}, 'mesh')).toMatchObject({ state: 'trying', text: 'szukam…' });
    expect(row(st(2, false), { relayedTo: 2 }, 'mesh')).toMatchObject({ state: 'sent', text: 'przekazano 2 telefonom' });
    expect(row(st(0, false), {}, 'node')).toMatchObject({ state: 'trying', text: 'szukam węzła…' });
    expect(row(st(0, true), {}, 'node')).toMatchObject({ state: 'sent', text: 'wysyłam' });
    expect(row(st(0, true), { deliveredAt: T0 }, 'node').state).toBe('confirmed');
    expect(row(st(0, false), {}, 'lora')).toMatchObject({ state: 'off', text: 'brak modułu' });
    expect(relayedText(1)).toBe('przekazano 1 telefonowi');
  });

  it('„przekazano 2 telefonom” na liście „Moje” z atrapy radia', async () => {
    let now = T0;
    const m = new FakeMesh({ kv: memoryKV(), trustedNodes: trusted, clock: () => now });
    const { id } = await m.publish({ type: 'SOS', data: { noLocation: true } });
    now += 10_000;
    m.relayTo(id, 'p1');
    m.relayTo(id, 'p2');
    m.relayTo(id, 'p1'); // ten sam telefon drugi raz się nie liczy
    const [r] = myReports(await m.bag(), trusted, now);
    expect(statusText(r!)).toBe('przekazano 2 telefonom · czeka na sztab');
  });

  it('ankieta: każda odpowiedź to osobne SURVEY z ref = SOS; sztab widzi co, ile osób, rannych', async () => {
    const m = new FakeMesh({ kv: memoryKV(), trustedNodes: trusted, clock: () => T0 });
    const { id } = await m.publish({ type: 'SOS', data: { noLocation: true } });
    const before = (await m.bag()).length;
    await m.publish({ type: 'SURVEY', data: { ref: fromHex(id), what: 'trapped' } });
    await m.publish({ type: 'SURVEY', data: { ref: fromHex(id), people: 3 } });
    await m.publish({ type: 'SURVEY', data: { ref: fromHex(id), injured: true } });
    const bag = await m.bag();
    expect(bag.length - before).toBe(3);
    const [s] = sosList(bag.map((b) => b.event), { trustedNodes: trusted });
    expect(s).toMatchObject({ id, what: 'trapped', people: 3, injured: true });
  });
});