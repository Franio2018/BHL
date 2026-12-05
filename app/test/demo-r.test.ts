// Iteracja DEMO-R, A2: potwierdzenia i przydział wracają przez mesh (W-15.3), telefon przestaje nieść
// dostarczone (W-20.2), podpisana migawka płynie przez mesh (W-J1.6). Prawdziwy węzeł A1 po HTTP
// + sesje plotki w pamięci (bez telefonów; radio sprawdza człowiek na S24 + A3, W-K11).
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { TOMBSTONE_MS, createEvent, decodeSnapshot, generateKeyPair, signSnapshot, toHex } from '@iskra/core';
import { IskraNode, type SnapshotContentFn } from '../../server/src/node.ts';
import { createNodeServer } from '../../server/src/http.ts';
import { decodeFrame, encodeFrame } from '../src/mesh/frames.ts';
import { GossipSession, bagGossipStore } from '../src/mesh/gossip.ts';
import { NodeSync } from '../src/mesh/sync.ts';
import { MemNet, T0, autoPush, clock, own, phone, type Phone } from './helpers.ts';

const nodeKey = generateKeyPair();
const NODE = toHex(nodeKey.publicKey);
let cleanup: (() => void)[] = [];
afterEach(() => {
  cleanup.forEach((f) => f());
  cleanup = [];
});

const POINT = { id: 'p1', name: 'Szkoła nr 3', kind: 'shelter', people: 40, capacity: 120 };

async function startNode(snapshotContent?: SnapshotContentFn) {
  let t = T0;
  const seedKey = generateKeyPair();
  const team = createEvent({ secretKey: seedKey.secretKey, type: 'TEAM', ts: T0 - 1e6, data: { name: 'OSP Ekipa 1' } });
  const node = await IskraNode.create({ dbPath: ':memory:', key: nodeKey, seed: [team.raw], clock: () => (t += 10), snapshotContent });
  const server: Server = createNodeServer(node);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  cleanup.push(() => server.close(), () => node.shutdown());
  return { node, url, team };
}

/** Spotkanie dwóch telefonów: sesja plotki do uspokojenia, potem rozłączenie. */
async function meet(c: ReturnType<typeof clock>, a: Phone, b: Phone) {
  const net = new MemNet(c.now);
  autoPush(net, [a, b]);
  const link = net.connect(a, b);
  await net.settle();
  link.sa.close();
  link.sb.close();
  return link;
}

const sync = (p: Phone, url: string, c: ReturnType<typeof clock>) =>
  new NodeSync({ bag: p.bag, url: () => url, ingestOptions: p.opts, now: c.now }).syncOnce();

/** „Niosę N”: jak `Mesh.recount` (bez zaufanych i bez dostarczonych). */
async function carrying(p: Phone) {
  return (await p.bag.all()).filter((e) => !e.trusted && e.deliveredAt === undefined).length;
}

describe('W-15.3: NODE_ACK i ASSIGN wracają przez mesh', () => {
  it('A nie był przy węźle; B wraca do A: na A „✓ dotarło” i „🚑 Ekipa w drodze”', async () => {
    const { node, url, team } = await startNode();
    const c = clock();
    const a = await phone('A', [NODE]);
    const b = await phone('B', [NODE]);
    const sos = await own(a, c.now(), 'SOS');

    await meet(c, a, b); // A → B
    c.advance(60_000);
    await sync(b, url, c); // B przy węźle: NODE_ACK
    await node.assign({ ref: sos.id, team: team.id });
    c.advance(1_000);
    await sync(b, url, c); // ASSIGN w polu out
    expect((await b.bag.all()).map((e) => e.type).sort()).toEqual(['ASSIGN', 'NODE_ACK']);

    c.advance(60_000);
    await meet(c, b, a); // B wraca do A
    const mine = await a.bag.get(sos.id);
    expect(mine?.deliveredAt).toBe(c.now());
    const assign = (await a.bag.all()).find((e) => e.type === 'ASSIGN');
    expect(assign?.ref).toBe(sos.id);
    expect(assign?.trusted).toBe(true);
    expect(assign?.via).toBe('mesh');
    // zdarzenia węzła A niesie dalej, ale nie oddaje ich węzłowi
    expect((await a.bag.forNode(c.now())).map((e) => e.type)).toEqual(['SOS']);
  });

  it('łańcuch: potwierdzenie idzie B → C → A (A i C nigdy nie byli przy węźle)', async () => {
    const { url } = await startNode();
    const c = clock();
    const [a, b, cc] = await Promise.all([phone('A', [NODE]), phone('B', [NODE]), phone('C', [NODE])]);
    const ev = await own(a, c.now());
    await meet(c, a, cc);
    await meet(c, cc, b);
    await sync(b, url, c);
    await meet(c, b, cc);
    expect(await cc.bag.get(ev.id)).toBeUndefined(); // C przestał nieść
    await meet(c, cc, a);
    expect((await a.bag.get(ev.id))?.deliveredAt).toBeDefined();
  });

  it('fałszywe NODE_ACK od sąsiada nie ucisza SOS', async () => {
    const c = clock();
    const a = await phone('A', [NODE]);
    const evil = await phone('X', [NODE]);
    const sos = await own(a, c.now(), 'SOS');
    const fake = createEvent({ secretKey: evil.key.secretKey, type: 'NODE_ACK', ts: c.now(), data: { ids: [Uint8Array.from(Buffer.from(sos.id.slice(0, 16), 'hex'))] } });
    const s = new GossipSession({ store: bagGossipStore(a.bag, a.opts), send: () => {}, now: c.now });
    await s.onFrame(encodeFrame({ k: 'events', items: [[fake.raw, 1]] }));
    expect(s.stats.rejected).toBe(1);
    expect((await a.bag.get(sos.id))?.deliveredAt).toBeUndefined();
  });
});

describe('W-20.2: po NODE_ACK telefon przestaje nieść; nagrobki 48 h', () => {
  it('licznik „niosę” na B spada po potwierdzeniu', async () => {
    const { url } = await startNode();
    const c = clock();
    const a = await phone('A', [NODE]);
    const b = await phone('B', [NODE]);
    await own(a, c.now(), 'SOS');
    await own(a, c.now());
    await meet(c, a, b);
    expect(await carrying(b)).toBe(2);
    await sync(b, url, c);
    expect(await carrying(b)).toBe(0);
    expect(await b.bag.forNode(c.now())).toEqual([]);
  });

  it('T-ACK: potwierdzenie przyszło przed zgłoszeniem; przez 48 h nikt go ponownie nie przyjmuje', async () => {
    const { url } = await startNode();
    const c = clock();
    const [a, b, d, e] = await Promise.all([phone('A', [NODE]), phone('B', [NODE]), phone('D', [NODE]), phone('E', [NODE])]);
    const ev = await own(a, c.now());
    await meet(c, a, b);
    await meet(c, a, e); // E niesie zgłoszenie, ale potwierdzenia nie zobaczy
    await sync(b, url, c);
    await meet(c, b, d); // D dostaje samo NODE_ACK, zgłoszenia nie miał
    const id8 = ev.id.slice(0, 16);
    expect(await d.bag.knows(id8)).toBe(true);

    c.advance(TOMBSTONE_MS - 60_000);
    await meet(c, e, d); // E próbuje oddać zgłoszenie D
    expect(await d.bag.get(ev.id)).toBeUndefined();
    // D oddało E potwierdzenie (NODE_ACK ma TTL 48 h), więc E też przestaje nieść
    expect(await e.bag.get(ev.id)).toBeUndefined();

    // NODE_ACK sam nie dostaje nagrobka (MODEL_DANYCH.md, pkt 4, reguła 5)
    const ack = (await d.bag.all()).find((x) => x.type === 'NODE_ACK')!;
    expect(await d.bag.hasTombstone(ack.id8)).toBe(false);

    // po 48 h nagrobki znikają
    c.advance(120_000);
    await d.bag.expire(c.now());
    expect(await d.bag.hasTombstone(id8)).toBe(false);
  });

  it('własne potwierdzone nie dostaje nagrobka i zostaje w torbie z deliveredAt', async () => {
    const { url } = await startNode();
    const c = clock();
    const a = await phone('A', [NODE]);
    const ev = await own(a, c.now(), 'SOS');
    await sync(a, url, c);
    expect((await a.bag.get(ev.id))?.deliveredAt).toBe(c.now());
    expect(await a.bag.hasTombstone(ev.id.slice(0, 16))).toBe(false);
  });
});

describe('W-J1.6: podpisana migawka przez mesh (ramka snap)', () => {
  const content: SnapshotContentFn = () => ({ points: [POINT], incidents: [] });

  it('B był przy węźle, przynosi migawkę do A; A nie łączył się z węzłem', async () => {
    const { url } = await startNode(content);
    const c = clock();
    const a = await phone('A', [NODE]);
    const b = await phone('B', [NODE]);
    const r = await sync(b, url, c);
    expect(r.snap).toBe(true);
    expect(await a.bag.snapshots()).toEqual([]);

    const link = await meet(c, b, a);
    expect(link.sa.stats.sentSnaps).toBe(1);
    expect(link.sb.stats.acceptedSnaps).toBe(1);
    const [snap] = (await a.bag.snapshots()).map((x) => decodeSnapshot(x));
    expect(snap.node).toBe(NODE);
    expect(snap.view).toBe('resident');
    expect(snap.points).toEqual([POINT]);
    // bajty migawki takie same jak u B (bez ponownego kodowania)
    expect((await a.bag.snapshotGens())[0].raw).toEqual((await b.bag.snapshotGens())[0].raw);
  });

  it('acked w migawce czyści torbę jak NODE_ACK', async () => {
    const { url } = await startNode(content);
    const c = clock();
    const [a, b, cc] = await Promise.all([phone('A', [NODE]), phone('B', [NODE]), phone('C', [NODE])]);
    const ev = await own(a, c.now());
    await meet(c, a, b);
    await meet(c, a, cc);
    await sync(b, url, c);
    // C dostaje tylko migawkę (bez zdarzeń): ramka snap prosto z torby B
    const snapRaw = (await b.bag.snapshotGens())[0].raw;
    const s = new GossipSession({ store: bagGossipStore(cc.bag, cc.opts), send: () => {}, now: c.now });
    await s.onFrame(encodeFrame({ k: 'snap', raw: snapRaw }));
    expect(s.stats.acceptedSnaps).toBe(1);
    expect(await cc.bag.get(ev.id)).toBeUndefined();
    expect(await cc.bag.knows(ev.id.slice(0, 16))).toBe(true);
  });

  it('ta sama migawka nie jedzie drugi raz; nowsza zastępuje starszą', async () => {
    const { url, node } = await startNode(content);
    const c = clock();
    const a = await phone('A', [NODE]);
    const b = await phone('B', [NODE]);
    await sync(b, url, c);
    await meet(c, b, a);
    const again = await meet(c, b, a);
    expect(again.sa.stats.sentSnaps + again.sb.stats.sentSnaps).toBe(0);

    // nowe zdarzenie na węźle → nowa migawka (większe gen)
    const old = (await a.bag.snapshotGens())[0].gen;
    await own(b, c.now());
    await sync(b, url, c);
    expect(node.status().events).toBeGreaterThan(0);
    const third = await meet(c, b, a);
    expect(third.sa.stats.sentSnaps).toBe(1);
    const list = await a.bag.snapshotGens();
    expect(list).toHaveLength(1);
    expect(list[0].gen).toBeGreaterThan(old);
  });

  it('migawka w hello: sąsiad, który ma nowszą, nie dostaje starszej', async () => {
    const c = clock();
    const a = await phone('A', [NODE]);
    const older = signSnapshot({ view: 'resident', points: [], incidents: [] }, nodeKey, T0 - 10_000);
    const newer = signSnapshot({ view: 'resident', points: [POINT], incidents: [] }, nodeKey, T0 - 5_000);
    expect((await a.bag.acceptSnapshot(newer, { trustedNodes: a.opts.trustedNodes, now: c.now() })).ok).toBe(true);
    const r = await a.bag.acceptSnapshot(older, { trustedNodes: a.opts.trustedNodes, now: c.now() });
    expect(r).toEqual({ ok: false, reason: 'stale' });

    const sent: Uint8Array[] = [];
    const s = new GossipSession({ store: bagGossipStore(a.bag, a.opts), send: (f) => void sent.push(f), now: c.now });
    await s.start();
    const hello = decodeFrame(sent[0]);
    expect(hello.k === 'hello' && hello.snaps.map(([n, g]) => [toHex(n), g])).toEqual([[NODE.slice(0, 16), T0 - 5_000]]);
    // sąsiad ogłasza, że ma tę samą gen: po jego have nie wysyłamy snap
    await s.onFrame(encodeFrame({ k: 'hello', proto: 1, flags: 0, bag: 0, snaps: [[hello.k === 'hello' ? hello.snaps[0][0] : new Uint8Array(8), T0 - 5_000]] }));
    await s.onFrame(encodeFrame({ k: 'have', ids: [] }));
    expect(sent.map((f) => decodeFrame(f).k)).toEqual(['hello', 'have']);
  });

  it('podrobiona migawka (klucz spoza listy zaufanych) jest odrzucona', async () => {
    const c = clock();
    const a = await phone('A', [NODE]);
    const fake = signSnapshot({ view: 'resident', points: [POINT], incidents: [] }, generateKeyPair(), T0);
    const s = new GossipSession({ store: bagGossipStore(a.bag, a.opts), send: () => {}, now: c.now });
    await s.onFrame(encodeFrame({ k: 'snap', raw: fake }));
    expect(s.stats.acceptedSnaps).toBe(0);
    expect(await a.bag.snapshots()).toEqual([]);
  });
});
