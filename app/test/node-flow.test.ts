// Od zgłoszenia do reakcji na prawdziwym węźle A1 (w pamięci): W-06.6, W-15.1, W-15.2.
import { describe, expect, it } from 'vitest';
import {
  createEvent, credibilityText, decodeSnapshot, decodeWire, fromHex, generateKeyPair, hazardData, incidents, points, snapshotContent, sosList, toHex,
  type Pos, type SnapshotIncident,
} from '@iskra/core';
import { IskraNode } from '../../server/src/node.ts';
import { FakeMesh, memoryKV, type SyncTransport } from '../src/api/fake-mesh.ts';
import { myReports, phoneIncidents, phonePoints, phoneSituation, statusText } from '../src/situation.ts';

const T0 = 1_800_000_000_000;
const pos = (m: number, ts: number): Pos => ({ lat: 52_218_500 + Math.round(m / 0.11132), lon: 20_990_010, acc: 10, fixTs: ts });

async function setup() {
  let now = T0;
  const clock = () => now;
  const nodeKey = generateKeyPair();
  const seedKey = generateKeyPair();
  const team = createEvent({ secretKey: seedKey.secretKey, publicKey: seedKey.publicKey, type: 'TEAM', ts: T0 - 3_600_000, data: { name: 'OSP Ekipa 1' } });
  const trusted = new Set([toHex(nodeKey.publicKey)]);
  const seedAuthors = new Set([toHex(seedKey.publicKey)]);
  const node = await IskraNode.create({
    dbPath: ':memory:', key: nodeKey, seed: [team.raw], clock,
    snapshotContent: (events, view) => snapshotContent(events, view, { trustedNodes: trusted, seedAuthors }), // W-J1.6
  });
  const send: SyncTransport = async (items) => {
    const r = await node.sync(items.map(([raw, hops, via]) => ({ raw, hops, ...(via && via !== 'self' ? { via: via as 'mesh' } : {}) })));
    return { acks: r.acks, out: r.out, ...(r.snap ? { snap: r.snap } : {}) };
  };
  return { node, team, trusted, send, clock, tick: (ms: number) => (now += ms) };
}

describe('od zgłoszenia do reakcji (atrapa + węzeł A1)', () => {
  it('SOS: czeka → ✓ dotarło do sztabu → 🚑 ekipa w drodze', async () => {
    const s = await setup();
    const phone = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    const { id } = await phone.publish({ type: 'SOS', data: { noLocation: true } });
    const mine = async () => myReports(await phone.bag(), s.trusted, s.clock(), [s.team]).find((r) => r.item.event.id === id)!;

    expect((await mine()).status).toBe('held');
    await phone.syncWith(s.send); // w czasie „Cofnij” nic nie wychodzi
    expect(s.node.store.getEvent(id)).toBeUndefined();

    s.tick(6_000);
    expect((await mine()).status).toBe('waiting');
    await phone.syncWith(s.send);
    expect((await mine()).status).toBe('delivered');
    expect(statusText(await mine())).toMatch(/^✓ dotarło do sztabu \d\d:\d\d$/);

    await s.node.assign({ ref: id, team: s.team.id });
    await phone.syncWith(s.send);
    const r = await mine();
    expect(r.status).toBe('assigned');
    expect(statusText(r)).toMatch(/^🚑 ekipa w drodze: OSP Ekipa 1 \(\d\d:\d\d\)$/);
    expect((await phone.status()).carrying).toBe(0); // potwierdzone i ASSIGN nie liczą się do „niosę”
  });

  it('„Jestem bezpieczny”: zamknięte na telefonie od razu, po dotarciu CLOSE do węzła SOS znika z pilnych (W-10.1)', async () => {
    const s = await setup();
    const phone = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    const { id } = await phone.publish({ type: 'SOS', data: { noLocation: true } });
    s.tick(6_000);
    await phone.syncWith(s.send);
    const active = () => sosList(s.node.store.all().map((e) => decodeWire(e.raw)), { trustedNodes: s.trusted }).map((x) => x.id);
    expect(active()).toEqual([id]);

    await phone.publish({ type: 'CLOSE', data: { ref: fromHex(id), reason: 'safe' } });
    const r = myReports(await phone.bag(), s.trusted, s.clock(), [s.team]).find((x) => x.item.event.id === id)!;
    expect(r.status).toBe('closed');
    expect(statusText(r)).toBe('zamknięte · jestem bezpieczny');
    expect(active()).toEqual([id]); // sztab jeszcze nie wie
    await phone.syncWith(s.send);
    expect(active()).toEqual([]);
  });

  it('CLOSE od obcego (nie autora, nie węzła) niczego nie zamyka (W-10.1)', async () => {
    const s = await setup();
    const a = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    const x = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    const { id } = await a.publish({ type: 'SOS', data: { noLocation: true } });
    s.tick(6_000);
    await a.syncWith(s.send);
    // X ma SOS A z mesh i wysyła „mistake” do cudzego zgłoszenia
    await x.receive((await a.bag())[0]!.event.raw, 'mesh', 1);
    await x.publish({ type: 'CLOSE', data: { ref: fromHex(id), reason: 'mistake' } });
    s.tick(6_000);
    await x.syncWith(s.send);
    const log = s.node.store.all().map((e) => decodeWire(e.raw));
    expect(log.some((e) => e.type === 'CLOSE')).toBe(true); // węzeł je przyjął, ale stan pomija
    expect(sosList(log, { trustedNodes: s.trusted }).map((e) => e.id)).toEqual([id]);
    // a na telefonie A obce CLOSE też nic nie zmienia
    for (const b of await x.bag()) if (b.event.type === 'CLOSE') await a.receive(b.event.raw, 'mesh', 1);
    expect(myReports(await a.bag(), s.trusted, s.clock(), [s.team])[0]!.status).toBe('delivered');
  });

  it('„Zamknij” w sztabie: telefon autora pokazuje „zamknięte” po kontakcie z węzłem albo przez mesh (W-15.5)', async () => {
    const s = await setup();
    const a = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    const b = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    const ha = await a.publish({ type: 'HAZARD', data: hazardData({ category: 'fire', pos: pos(0, T0) }) });
    s.tick(60_000);
    const hb = await b.publish({ type: 'HAZARD', data: hazardData({ category: 'fire', pos: pos(40, s.clock()) }) });
    await b.receive((await a.bag())[0]!.event.raw, 'mesh', 1);
    s.tick(6_000);
    await b.syncWith(s.send);
    // Po NODE_ACK B nie niesie już zgłoszenia A, więc CLOSE do samego id incydentu (A) B by nie rozpoznało.
    // Dlatego „Zamknij” w sztabie zamyka każde zgłoszenie incydentu (W-37.6, MVP 8).
    for (const ref of [ha.id, hb.id]) await s.node.close({ ref });

    // B: przy najbliższym kontakcie z węzłem
    await b.syncWith(s.send);
    const rb = myReports(await b.bag(), s.trusted, s.clock(), [s.team]).find((r) => r.item.event.id === hb.id)!;
    expect(rb.status).toBe('closed');
    expect(statusText(rb)).toMatch(/^✓ zamknięte przez sztab \d\d:\d\d$/);
    expect(phoneIncidents(await b.bag(), s.trusted, [s.team])).toEqual([]);

    // A: bez węzła, CLOSE węzła przyniesione przez B
    for (const x of await b.bag()) if (x.event.type === 'CLOSE') await a.receive(x.event.raw, 'mesh', 1);
    expect(myReports(await a.bag(), s.trusted, s.clock(), [s.team])[0]!.status).toBe('closed');
  });

  it('CLOSE węzła do innego zgłoszenia incydentu, które telefon ma w torbie, też zamyka moje (W-15.5)', async () => {
    const s = await setup();
    const a = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    const b = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    const ha = await a.publish({ type: 'HAZARD', data: hazardData({ category: 'fire', pos: pos(0, T0) }) });
    s.tick(60_000);
    const hb = await b.publish({ type: 'HAZARD', data: hazardData({ category: 'fire', pos: pos(40, s.clock()) }) });
    await b.receive((await a.bag())[0]!.event.raw, 'mesh', 1);
    s.tick(6_000);
    await a.syncWith(s.send);
    const close = await s.node.close({ ref: ha.id });
    await b.receive(close.raw, 'mesh', 1); // B wciąż niesie zgłoszenie A (bez kontaktu z węzłem)
    expect(myReports(await b.bag(), s.trusted, s.clock(), [s.team]).find((r) => r.item.event.id === hb.id)!.status).toBe('closed');
  });

  it('HAZARD: ASSIGN do innego zgłoszenia tego samego incydentu (przez also) daje „ekipa w drodze” obu autorom', async () => {
    const s = await setup();
    const a = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    const b = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    const ha = await a.publish({ type: 'HAZARD', data: hazardData({ category: 'accident', pos: pos(0, T0) }) });
    s.tick(60_000);
    const hb = await b.publish({ type: 'HAZARD', data: hazardData({ category: 'accident', pos: pos(60, s.clock()) }) });
    // B przenosi zgłoszenie A (mesh) i oddaje oba węzłowi
    const raw = s.node.store.getEvent(ha.id)?.raw ?? (await a.bag())[0]!.event.raw;
    await b.receive(raw, 'mesh', 1);
    s.tick(6_000);
    await b.syncWith(s.send);
    await s.node.assign({ ref: ha.id, team: s.team.id, also: [hb.id.slice(0, 16)] }); // dashboard dodaje also
    await b.syncWith(s.send);
    const rb = myReports(await b.bag(), s.trusted, s.clock(), [s.team]);
    expect(rb[0]!.status).toBe('assigned');
  });

  it('operator: dwa telefony −10 i −5 przez węzeł → 85 na obu i w sztabie (W-22.3, krok demo)', async () => {
    const s = await setup();
    const seedKey = generateKeyPair();
    const point = createEvent({
      secretKey: seedKey.secretKey, publicKey: seedKey.publicKey, type: 'POINT', ts: T0 - 3_600_000,
      data: { name: 'Punkt wody', kind: 'water', pos: pos(0, T0), capacity: 0, generator: false, stock: { water: 100, food: 0, fuel: 0, meds: 0 }, people: 0 },
    });
    await s.node.loadSeed([point.raw]);
    const seedAuthors = new Set([toHex(seedKey.publicKey)]);
    const a = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    const b = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    await a.publish({ type: 'STOCK_DELTA', data: { ref: fromHex(point.id), resource: 'water', delta: -10 } });
    s.tick(1_000);
    await b.publish({ type: 'STOCK_DELTA', data: { ref: fromHex(point.id), resource: 'water', delta: -5 } });
    s.tick(6_000);
    await a.syncWith(s.send);
    await b.syncWith(s.send);
    // węzeł nie oddaje cudzych zdarzeń w `out` (tylko ASSIGN, CLOSE); telefony wymieniają je przez mesh
    await a.receive((await b.bag()).find((x) => x.event.type === 'STOCK_DELTA')!.event.raw, 'mesh', 1);
    await b.receive((await a.bag()).find((x) => x.event.type === 'STOCK_DELTA' && x.event.data.delta === -10)!.event.raw, 'mesh', 1);
    for (const p of [a, b]) expect(phonePoints(await p.bag(), [point], seedAuthors)[0]!.stock.water).toBe(85);
    const log = s.node.store.all().map((e) => decodeWire(e.raw));
    expect(points([point, ...log], { seedAuthors })[0]!.stock.water).toBe(85);
  });

  it('„Już nieaktualne”: A zgłasza, B oznacza, po dotarciu B do węzła sztab widzi fałszywy alarm (W-07.2)', async () => {
    const s = await setup();
    const a = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    const b = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    const h = await a.publish({ type: 'HAZARD', data: hazardData({ category: 'flood', pos: pos(0, T0) }) });
    s.tick(6_000);
    await b.receive((await a.bag())[0]!.event.raw, 'mesh', 1);
    const before = phoneIncidents(await b.bag(), s.trusted)[0]!;
    expect(before.mine).toBe(false);
    expect(before.deniedByMe).toBe(false);
    await b.publish({ type: 'DENY', data: { ref: fromHex(h.id) } });
    const after = phoneIncidents(await b.bag(), s.trusted)[0]!;
    expect(after.deniedByMe).toBe(true);
    expect(after.label).toBe('false_alarm');
    await b.syncWith(s.send);
    const log = s.node.store.all().map((e) => decodeWire(e.raw));
    const [i] = incidents(log, { trustedNodes: s.trusted });
    expect(i!.label).toBe('false_alarm');
    expect(credibilityText(i!)).toBe('fałszywy alarm (1 × „już nieaktualne”)');
  });

  it('migawka: B był przy węźle i przenosi ją do A, który węzła nie widział (W-J1.6)', async () => {
    const s = await setup();
    const w = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    const b = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    const a = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    await w.publish({ type: 'HAZARD', data: hazardData({ category: 'collapse', pos: pos(0, T0) }) });
    await w.publish({ type: 'SOS', data: { noLocation: true } });
    s.tick(6_000);
    await w.syncWith(s.send);
    await b.syncWith(s.send); // B dostaje migawkę resident z incydentem
    const [snapB] = await b.snapshots();
    expect(snapB).toBeDefined();
    expect(a.receiveSnapshot(snapB!)).toBe(true); // „przez mesh”
    const snap = decodeSnapshot((await a.snapshots())[0]!);
    expect(snap.view).toBe('resident');
    expect((snap.incidents as SnapshotIncident[]).map((i) => i.category)).toEqual(['collapse']);
    expect(snap.sos).toBeUndefined(); // SOS tylko w widoku staff
  });

  it('merge na telefonie: incydent z migawki + zgłoszenie świadka z torby; moje zgłoszenie „dotarło” po migawce (W-12.3)', async () => {
    const s = await setup();
    const a = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    const b = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    const atNode = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    await atNode.publish({ type: 'HAZARD', data: hazardData({ category: 'collapse', pos: pos(0, T0) }) });
    const mine = await a.publish({ type: 'HAZARD', data: hazardData({ category: 'fire', pos: pos(3000, T0) }) });
    s.tick(6_000);
    await atNode.syncWith(s.send);
    // przed migawką: A widzi tylko swoje
    expect(phoneIncidents(await a.bag(), s.trusted, [s.team], await a.snapshots()).map((i) => i.category)).toEqual(['fire']);
    // B niesie zgłoszenie A do węzła i wraca z migawką (A nie dostał NODE_ACK)
    await b.receive((await a.bag())[0]!.event.raw, 'mesh', 1);
    await b.syncWith(s.send);
    a.receiveSnapshot((await b.snapshots())[0]!);
    const snaps = await a.snapshots();
    const list = phoneIncidents(await a.bag(), s.trusted, [s.team], snaps);
    expect(list.map((i) => i.category).sort()).toEqual(['collapse', 'fire']);
    expect(list.find((i) => i.category === 'fire')!.reports).toBe(1); // moje z torby i z migawki to jedno zgłoszenie
    const situation = phoneSituation(await a.bag(), s.trusted, [s.team], snaps);
    const r = myReports(await a.bag(), s.trusted, s.clock(), [s.team], list, situation).find((x) => x.item.event.id === mine.id)!;
    expect(r.status).toBe('delivered'); // migawka ma moje id8 w `acked` (jak NODE_ACK)
  });

  it('węzeł nieosiągalny: status zostaje „czeka”, a stan pokazuje brak węzła', async () => {
    const s = await setup();
    const phone = new FakeMesh({ kv: memoryKV(), trustedNodes: s.trusted, clock: s.clock });
    await phone.publish({ type: 'SOS', data: { noLocation: true } });
    s.tick(6_000);
    expect(await phone.syncWith(async () => Promise.reject(new Error('brak sieci')))).toBe(false);
    expect((await phone.status()).node.reachable).toBe(false);
    expect(myReports(await phone.bag(), s.trusted, s.clock(), [s.team])[0]!.status).toBe('waiting');
  });
});
