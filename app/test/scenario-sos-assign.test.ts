// Scenariusz z testów 6.12: A składa SOS → B łączy się z A → rozłącza → B u operatora →
// operator wysyła pomoc → B wychodzi → B znowu spotyka A. Czy A wie, że pomoc jedzie?
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createEvent, generateKeyPair, sosData, toHex } from '@iskra/core';
import { IskraNode } from '../../server/src/node.ts';
import { createNodeServer } from '../../server/src/http.ts';
import { NodeSync } from '../src/mesh/sync.ts';
import { MemNet, T0, clock, own, phone } from './helpers.ts';

const nodeKey = generateKeyPair();
const NODE = toHex(nodeKey.publicKey);
let cleanup: (() => void)[] = [];
afterEach(() => {
  cleanup.forEach((f) => f());
  cleanup = [];
});

describe('SOS → kurier B → operator → B wraca do A', () => {
  it('A dostaje przez mesh potwierdzenie i przydział ekipy do swojego SOS', async () => {
    const c = clock(T0);
    const seedKey = generateKeyPair();
    const team = createEvent({ secretKey: seedKey.secretKey, type: 'TEAM', ts: T0 - 1e6, data: { name: 'OSP Ekipa 1' } });
    const node = await IskraNode.create({ dbPath: ':memory:', key: nodeKey, seed: [team.raw], clock: () => c.now() });
    const server = createNodeServer(node);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    cleanup.push(() => server.close(), () => node.shutdown());

    const a = await phone('A', [NODE]);
    const b = await phone('B', [NODE]);

    // 1. A składa SOS (okno „Cofnij” minęło)
    const sos = await own(a, c.now(), 'SOS');
    void sosData;
    // 2–3. B łączy się z A, dostaje SOS, rozłącza się
    const net1 = new MemNet(c.now);
    net1.connect(a, b);
    await net1.settle();
    expect(await b.bag.get(sos.id)).toBeDefined();

    // 4. B u operatora: sync z węzłem
    c.advance(60_000);
    const sync = new NodeSync({ bag: b.bag, url: () => url, ingestOptions: b.opts, now: c.now });
    await sync.syncOnce();
    // 5. operator wysyła pomoc do SOS
    await node.assign({ ref: sos.id, team: team.id });
    // B dostaje ASSIGN przy kolejnym syncu (co 5 s), zanim wyjdzie z sieci węzła
    c.advance(5_000);
    const r = await sync.syncOnce();
    expect(r.out).toBe(1);
    const onB = (await b.bag.all()).map((e) => e.type);
    expect(onB).toContain('ASSIGN');
    expect(onB).toContain('NODE_ACK');

    // 6–7. B wychodzi od operatora i znowu łączy się z A (nowa sesja)
    c.advance(60_000);
    const net2 = new MemNet(c.now);
    net2.connect(a, b);
    await net2.settle();

    // 8. A: przydział i potwierdzenie w torbie, SOS „dostarczony”
    const onA = await a.bag.all();
    const assign = onA.find((e) => e.type === 'ASSIGN');
    expect(assign?.ref).toBe(sos.id);
    expect(assign?.trusted).toBe(true);
    expect((await a.bag.get(sos.id))?.deliveredAt).toBeDefined();
  });

  it('gdy B wyjdzie od operatora przed kolejnym syncem, A nic nie dostaje (B nie ma przydziału)', async () => {
    const c = clock(T0);
    const seedKey = generateKeyPair();
    const team = createEvent({ secretKey: seedKey.secretKey, type: 'TEAM', ts: T0 - 1e6, data: { name: 'OSP Ekipa 1' } });
    const node = await IskraNode.create({ dbPath: ':memory:', key: nodeKey, seed: [team.raw], clock: () => c.now() });
    const server = createNodeServer(node);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    cleanup.push(() => server.close(), () => node.shutdown());

    const a = await phone('A', [NODE]);
    const b = await phone('B', [NODE]);
    const sos = await own(a, c.now(), 'SOS');
    const net1 = new MemNet(c.now);
    net1.connect(a, b);
    await net1.settle();
    await new NodeSync({ bag: b.bag, url: () => url, ingestOptions: b.opts, now: c.now }).syncOnce();
    await node.assign({ ref: sos.id, team: team.id }); // operator klika, B już wyszedł
    const net2 = new MemNet(c.now);
    net2.connect(a, b);
    await net2.settle();
    expect((await a.bag.all()).some((e) => e.type === 'ASSIGN')).toBe(false);
  });
});
