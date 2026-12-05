// W-17.1, W-20.1, UC-5, UC-7: telefon oddaje torbę prawdziwemu węzłowi (server/ A1) po HTTP w CBOR.
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { createEvent, generateKeyPair, ingest, toHex } from '@iskra/core';
import { IskraNode } from '../../server/src/node.ts';
import { createNodeServer } from '../../server/src/http.ts';
import { NodeSync } from '../src/mesh/sync.ts';
import { T0, own, phone } from './helpers.ts';

const nodeKey = generateKeyPair();
const NODE = toHex(nodeKey.publicKey);
let cleanup: (() => void)[] = [];
afterEach(() => {
  cleanup.forEach((f) => f());
  cleanup = [];
});

async function startNode() {
  let t = T0;
  const seedKey = generateKeyPair();
  const team = createEvent({ secretKey: seedKey.secretKey, type: 'TEAM', ts: T0 - 1e6, data: { name: 'OSP Ekipa 1' } });
  const node = await IskraNode.create({ dbPath: ':memory:', key: nodeKey, seed: [team.raw], clock: () => (t += 10) });
  const server: Server = createNodeServer(node);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  cleanup.push(() => server.close(), () => node.shutdown());
  return { node, url, team };
}

describe('sync z węzłem (POST /api/sync)', () => {
  it('własne zgłoszenie trafia na węzeł, NODE_ACK oznacza je jako dostarczone', async () => {
    const { node, url } = await startNode();
    const b = await phone('B', [NODE]);
    const ev = await own(b, T0);
    const sync = new NodeSync({ bag: b.bag, url: () => url, ingestOptions: b.opts, now: () => T0 + 100 });
    const r = await sync.syncOnce();
    expect(r.sent).toBe(1);
    expect(r.acks).toBe(1);
    expect(node.eventsJson().some((e) => e.id === ev.id)).toBe(true);
    const mine = await b.bag.get(ev.id);
    expect(mine?.deliveredAt).toBe(T0 + 100);
    expect(sync.state.lastOkAt).toBe(T0 + 100);
    // NODE_ACK jest w torbie (poniesie go plotka), ale nie wraca do węzła
    const all = await b.bag.all();
    expect(all.some((e) => e.type === 'NODE_ACK' && e.trusted)).toBe(true);
    expect((await b.bag.forNode(T0 + 200)).map((e) => e.type)).toEqual(['HAZARD']);
  });

  it('W-20.1: B oddaje cudze zgłoszenie A (A nigdy nie był przy węźle); węzeł ma to samo id i via=mesh', async () => {
    const { node, url } = await startNode();
    const a = await phone('A', [NODE]);
    const b = await phone('B', [NODE]);
    const ev = await own(a, T0, 'SOS');
    await ingest({ raw: ev.raw, via: 'mesh', hops: 1, now: T0 }, b.bag, b.opts);
    await new NodeSync({ bag: b.bag, url: () => url, ingestOptions: b.opts, now: () => T0 + 100 }).syncOnce();
    const onNode = node.eventsJson().find((e) => e.id === ev.id);
    expect(onNode).toBeDefined();
    expect(onNode!.via).toBe('mesh');
    expect(onNode!.hops).toBe(1);
    // cudze potwierdzone: B przestaje je nieść, nagrobek
    expect(await b.bag.get(ev.id)).toBeUndefined();
    expect(await b.bag.knows(ev.id.slice(0, 16))).toBe(true);
  });

  it('to samo zgłoszenie oddane dwa razy jest na węźle raz', async () => {
    const { node, url } = await startNode();
    const b = await phone('B', []); // bez zaufania: NODE_ACK odrzucony, więc B oddaje zgłoszenie ponownie
    const ev = await own(b, T0);
    const sync = new NodeSync({ bag: b.bag, url: () => url, ingestOptions: b.opts, now: () => T0 + 100 });
    await sync.syncOnce();
    await sync.syncOnce();
    expect(node.eventsJson().filter((e) => e.id === ev.id)).toHaveLength(1);
  });

  it('UC-7: ASSIGN z pola out trafia do torby autora zgłoszenia', async () => {
    const { node, url, team } = await startNode();
    const b = await phone('B', [NODE]);
    const ev = await own(b, T0);
    const sync = new NodeSync({ bag: b.bag, url: () => url, ingestOptions: b.opts, now: () => T0 + 100 });
    await sync.syncOnce();
    await node.assign({ ref: ev.id, team: team.id });
    const r = await sync.syncOnce();
    expect(r.out).toBe(1);
    const assign = (await b.bag.all()).find((e) => e.type === 'ASSIGN');
    expect(assign?.ref).toBe(ev.id);
    expect(assign?.trusted).toBe(true);
  });

  it('ASSIGN od węzła spoza listy zaufanych jest odrzucony', async () => {
    const { node, url, team } = await startNode();
    const b = await phone('B', [toHex(generateKeyPair().publicKey)]);
    const ev = await own(b, T0);
    const sync = new NodeSync({ bag: b.bag, url: () => url, ingestOptions: b.opts, now: () => T0 + 100 });
    await sync.syncOnce();
    await node.assign({ ref: ev.id, team: team.id });
    await sync.syncOnce();
    expect((await b.bag.all()).map((e) => e.type)).toEqual(['HAZARD']);
  });

  it('wstrzymane przez „Cofnij” nie jedzie do węzła', async () => {
    const { node, url } = await startNode();
    const b = await phone('B', [NODE]);
    const ev = await own(b, T0, 'SOS', T0 + 5_000);
    const r = await new NodeSync({ bag: b.bag, url: () => url, ingestOptions: b.opts, now: () => T0 + 1_000 }).syncOnce();
    expect(r.sent).toBe(0);
    expect(node.eventsJson().some((e) => e.id === ev.id)).toBe(false);
  });

  it('bez węzła: błąd w stanie, a automatyczny sync ponawia próby', async () => {
    const b = await phone('B', [NODE]);
    let calls = 0;
    const sync = new NodeSync({
      bag: b.bag,
      url: () => 'http://192.0.2.1:5080',
      ingestOptions: b.opts,
      intervalMs: 5,
      fetch: async () => {
        calls++;
        throw new Error('Failed to fetch');
      },
    });
    sync.start();
    await new Promise((r) => setTimeout(r, 60));
    sync.stop();
    expect(calls).toBeGreaterThan(2);
    expect(sync.state.lastError).toBe('Failed to fetch');
    expect(sync.state.lastOkAt).toBeUndefined();
  });
});
