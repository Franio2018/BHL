// W-J1.2, W-20.1, W-22.1, W-05.2: sesja plotki na 2, 3 i 10 telefonach w pamięci.
import { describe, expect, it } from 'vitest';
import { createEvent, decodeWire, fromHex, generateKeyPair, toHex } from '@iskra/core';
import { decodeFrame, encodeFrame } from '../src/mesh/frames.ts';
import { GossipSession, bagGossipStore } from '../src/mesh/gossip.ts';
import { MemNet, autoPush, clock, own, phone, type Phone } from './helpers.ts';

const ids = async (p: Phone) => (await p.bag.all()).map((e) => e.id).sort();

async function phones(n: number) {
  const out: Phone[] = [];
  for (let i = 0; i < n; i++) out.push(await phone(`P${i}`));
  return out;
}

describe('sesja plotki', () => {
  it('2 telefony: po wymianie oba mają sumę zdarzeń, bez duplikatów', async () => {
    const c = clock();
    const [a, b] = await phones(2);
    await own(a!, c.now(), 'HAZARD');
    await own(a!, c.now(), 'SOS');
    await own(b!, c.now(), 'HAZARD');
    const net = new MemNet(c.now);
    net.connect(a!, b!);
    await net.settle();
    expect(await ids(a!)).toHaveLength(3);
    expect(await ids(a!)).toEqual(await ids(b!));
  });

  it('3 telefony w łańcuchu A–B–C: zgłoszenie A dociera do C przez B, z 2 przeskokami', async () => {
    const c = clock();
    const [a, b, cc] = await phones(3);
    const net = new MemNet(c.now);
    autoPush(net, [a!, b!, cc!]);
    net.connect(a!, b!);
    net.connect(b!, cc!);
    await net.settle();
    const ev = await own(a!, c.now());
    await net.settle();
    expect((await cc!.bag.get(ev.id))?.hops).toBe(2);
    expect((await b!.bag.get(ev.id))?.hops).toBe(1);
  });

  it('W-20.1: pośrednik nie koduje ponownie: bajty raw i id na C identyczne jak na A', async () => {
    const c = clock();
    const [a, b, cc] = await phones(3);
    const ev = await own(a!, c.now(), 'SOS');
    const net = new MemNet(c.now);
    net.connect(a!, b!);
    await net.settle();
    net.connect(b!, cc!);
    await net.settle();
    const got = await cc!.bag.get(ev.id);
    expect(toHex(got!.raw)).toBe(toHex(ev.raw));
    expect(decodeWire(got!.raw).id).toBe(ev.id);
    expect(got!.via).toBe('mesh');
  });

  it('10 telefonów w losowej spójnej sieci: wszyscy mają sumę, nikt nie ma duplikatów', async () => {
    const c = clock();
    const ps = await phones(10);
    const made: string[] = [];
    for (let i = 0; i < ps.length; i++) made.push((await own(ps[i]!, c.now(), i % 3 === 0 ? 'SOS' : 'HAZARD')).id);
    const net = new MemNet(c.now);
    autoPush(net, ps);
    // drzewo rozpinające + kilka dodatkowych krawędzi (deterministycznie)
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    for (let i = 1; i < ps.length; i++) net.connect(ps[Math.floor(rnd() * i)]!, ps[i]!);
    for (let k = 0; k < 5; k++) {
      const i = Math.floor(rnd() * 10);
      const j = Math.floor(rnd() * 10);
      if (i !== j) net.connect(ps[i]!, ps[j]!);
    }
    await net.settle();
    const want = [...made].sort();
    for (const p of ps) {
      const all = await p.bag.all();
      expect(all.map((e) => e.id).sort()).toEqual(want);
      expect(new Set(all.map((e) => e.id)).size).toBe(all.length);
    }
  }, 20_000); // 10 torb w fake-indexeddb: pod obciążeniem całego `npm test` bywa > 5 s

  it('plotka gorliwa: nowe zdarzenie idzie do już połączonego sąsiada bez nowej sesji', async () => {
    const c = clock();
    const [a, b] = await phones(2);
    const net = new MemNet(c.now);
    autoPush(net, [a!, b!]);
    const link = net.connect(a!, b!);
    await net.settle();
    const ev = await own(a!, c.now());
    await net.settle();
    expect(net.links).toHaveLength(1);
    expect(await b!.bag.get(ev.id)).toBeDefined();
    expect(link.sa.stats.sentEvents).toBe(1);
    // B nie odsyła go z powrotem do A
    expect(link.sb.stats.sentEvents).toBe(0);
  });

  it('W-05.2: wstrzymane zdarzenie nie wychodzi; po „Cofnij” sąsiad niczego nie dostaje', async () => {
    const c = clock();
    const [a, b] = await phones(2);
    const net = new MemNet(c.now);
    autoPush(net, [a!, b!]);
    net.connect(a!, b!);
    await net.settle();
    const ev = await own(a!, c.now(), 'SOS', c.now() + 5_000);
    await net.settle();
    c.advance(3_000);
    net.pushAll();
    await net.settle();
    expect(await b!.bag.get(ev.id)).toBeUndefined();
    expect(await a!.bag.undo(ev.id, c.now())).toBe(true);
    c.advance(10_000);
    net.pushAll();
    await net.settle();
    expect(await b!.bag.all()).toHaveLength(0);
  });

  it('W-05.2: wstrzymanego nie da się wyciągnąć ramką want', async () => {
    const c = clock();
    const a = await phone('A');
    const ev = await own(a, c.now(), 'SOS', c.now() + 5_000);
    const frames: Uint8Array[] = [];
    const s = new GossipSession({ store: bagGossipStore(a.bag, a.opts), send: (f) => void frames.push(f), now: c.now });
    await s.onFrame(encodeFrame({ k: 'want', ids: [fromHex(ev.id.slice(0, 16))] }));
    expect(frames).toHaveLength(0);
  });

  it('W-05.2: po upływie okna zdarzenie samo idzie do połączonego sąsiada', async () => {
    const c = clock();
    const [a, b] = await phones(2);
    const net = new MemNet(c.now);
    net.connect(a!, b!);
    await net.settle();
    const ev = await own(a!, c.now(), 'SOS', c.now() + 5_000);
    c.advance(5_001);
    net.pushAll(); // to robi Mesh po upływie okna
    await net.settle();
    expect((await b!.bag.get(ev.id))?.hops).toBe(1);
  });

  it('W-22.1: zdarzenie dochodzące dwiema drogami jest w torbie raz', async () => {
    const c = clock();
    const [a, b, cc, d] = await phones(4);
    const net = new MemNet(c.now);
    autoPush(net, [a!, b!, cc!, d!]);
    net.connect(a!, b!);
    net.connect(b!, cc!);
    net.connect(cc!, d!);
    net.connect(a!, d!);
    await net.settle();
    const ev = await own(a!, c.now());
    await net.settle();
    for (const p of [b!, cc!, d!]) expect((await p.bag.all()).map((e) => e.id)).toEqual([ev.id]);
    expect((await d!.bag.get(ev.id))?.hops).toBe(1);
  });

  it('SOS jest pierwszy w ramce have', async () => {
    const c = clock();
    const a = await phone('A');
    await own(a, c.now(), 'HAZARD');
    const sos = await own(a, c.now() + 1, 'SOS');
    const frames: Uint8Array[] = [];
    const s = new GossipSession({ store: bagGossipStore(a.bag, a.opts), send: (f) => void frames.push(f), now: () => c.now() + 10 });
    await s.start();
    const have = decodeFrame(frames[1]!);
    expect(have.k).toBe('have');
    expect(have.k === 'have' && toHex(have.ids[0]!)).toBe(sos.id.slice(0, 16));
  });

  it('fałszywka od sąsiada (zmieniony bajt) jest odrzucona i nie trafia do torby', async () => {
    const c = clock();
    const b = await phone('B');
    const k = generateKeyPair();
    const ev = createEvent({ secretKey: k.secretKey, type: 'SOS', ts: c.now(), data: { noLocation: true } });
    const bad = ev.raw.slice();
    bad[bad.length - 1] = bad[bad.length - 1]! ^ 1;
    const s = new GossipSession({ store: bagGossipStore(b.bag, b.opts), send: () => {}, now: c.now });
    await s.onFrame(encodeFrame({ k: 'events', items: [[bad, 1]] }));
    expect(s.stats.rejected).toBe(1);
    expect(await b.bag.all()).toHaveLength(0);
  });

  it('NODE_ACK od niezaufanego klucza przez mesh: odrzucony (jeden Ingest)', async () => {
    const c = clock();
    const b = await phone('B');
    const fake = generateKeyPair();
    const ack = createEvent({ secretKey: fake.secretKey, type: 'NODE_ACK', ts: c.now(), data: { ids: [new Uint8Array(8)] } });
    const s = new GossipSession({ store: bagGossipStore(b.bag, b.opts), send: () => {}, now: c.now });
    await s.onFrame(encodeFrame({ k: 'events', items: [[ack.raw, 1]] }));
    expect(s.stats.rejected).toBe(1);
  });

  it('zła ramka nie przerywa sesji', async () => {
    const c = clock();
    const [a, b] = await phones(2);
    const s = new GossipSession({ store: bagGossipStore(b!.bag, b!.opts), send: () => {}, now: c.now });
    await s.onFrame(new Uint8Array([0xff, 0x00]));
    const ev = await own(a!, c.now());
    await s.onFrame(encodeFrame({ k: 'events', items: [[ev.raw, 1]] }));
    expect(await b!.bag.get(ev.id)).toBeDefined();
  });
});
