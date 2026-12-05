// Od zgłoszenia do reakcji na prawdziwym węźle A1 (w pamięci): W-06.6, W-15.1, W-15.2.
import { describe, expect, it } from 'vitest';
import { createEvent, generateKeyPair, hazardData, toHex, type Pos } from '@iskra/core';
import { IskraNode } from '../../server/src/node.ts';
import { FakeMesh, memoryKV, type SyncTransport } from '../src/api/fake-mesh.ts';
import { myReports, statusText } from '../src/situation.ts';

const T0 = 1_800_000_000_000;
const pos = (m: number, ts: number): Pos => ({ lat: 52_218_500 + Math.round(m / 0.11132), lon: 20_990_010, acc: 10, fixTs: ts });

async function setup() {
  let now = T0;
  const clock = () => now;
  const nodeKey = generateKeyPair();
  const seedKey = generateKeyPair();
  const team = createEvent({ secretKey: seedKey.secretKey, publicKey: seedKey.publicKey, type: 'TEAM', ts: T0 - 3_600_000, data: { name: 'OSP Ekipa 1' } });
  const node = await IskraNode.create({ dbPath: ':memory:', key: nodeKey, seed: [team.raw], clock });
  const trusted = new Set([toHex(nodeKey.publicKey)]);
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
