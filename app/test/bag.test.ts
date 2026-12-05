import { describe, expect, it } from 'vitest';
import ack from '../../testvectors/ack.json' with { type: 'json' };
import { createEvent, fromHex, generateKeyPair, hazardData, ingest, toHex, type IngestOptions } from '@iskra/core';
import { DexieBag, IskraDb } from '../src/mesh/bag.ts';
import { loadOrCreateIdentity } from '../src/mesh/identity.ts';
import { T0, own, phone, uniqueDb } from './helpers.ts';

async function bagFromVector() {
  const db = new IskraDb(uniqueDb('ack'));
  const bag = new DexieBag(db);
  const opts: IngestOptions = { trustedNodes: new Set(ack.trustedNodes), self: ack.self };
  for (const b of ack.bagStart) await ingest({ raw: fromHex(b.wire), via: b.via as 'mesh', hops: b.hops, now: b.now }, bag, opts);
  return { bag, opts };
}

describe('DexieBag zachowuje się jak MemoryBag (testvectors/ack.json)', () => {
  for (const c of ack.phone) {
    it(c.name, async () => {
      const { bag, opts } = await bagFromVector();
      const results: string[] = [];
      for (const s of c.steps) {
        const r = await ingest({ raw: fromHex(s.wire), via: s.via as 'mesh', hops: s.hops, now: ack.now }, bag, opts);
        results.push(r.status === 'rejected' ? `rejected:${r.reason}` : r.status);
      }
      expect(results).toEqual(c.expect.results);
      const got = (await bag.all())
        .map((e) => ({ id: e.id, own: e.own, delivered: e.deliveredAt !== undefined }))
        .sort((x, y) => (x.id < y.id ? -1 : 1));
      expect(got).toEqual(c.expect.bag);
      expect(await bag.tombstoneIds()).toEqual(c.expect.tombstones);
    });
  }
});

describe('torba', () => {
  it('W-22.1: to samo zdarzenie od dwóch sąsiadów jest w torbie raz, z mniejszą liczbą przeskoków', async () => {
    const a = await phone('A');
    const b = await phone('B');
    const ev = await own(a, T0);
    expect((await ingest({ raw: ev.raw, via: 'mesh', hops: 3, now: T0 }, b.bag, b.opts)).status).toBe('accepted');
    expect((await ingest({ raw: ev.raw, via: 'mesh', hops: 1, now: T0 }, b.bag, b.opts)).status).toBe('duplicate');
    expect((await ingest({ raw: ev.raw, via: 'mesh', hops: 2, now: T0 }, b.bag, b.opts)).status).toBe('duplicate');
    const all = await b.bag.all();
    expect(all).toHaveLength(1);
    expect(all[0]!.hops).toBe(1);
  });

  it('W-05.3, W-06.5: zgłoszenie przetrwa zamknięcie i ponowne otwarcie bazy (restart aplikacji)', async () => {
    const name = uniqueDb('restart');
    const db1 = new IskraDb(name);
    const id1 = await loadOrCreateIdentity(db1);
    const bag1 = new DexieBag(db1);
    const ev = createEvent({ secretKey: id1.secretKey, type: 'HAZARD', ts: T0, data: hazardData({ category: 'fire' }) });
    await ingest({ raw: ev.raw, via: 'self', now: T0 }, bag1, { trustedNodes: new Set(), self: id1.publicKeyHex });
    db1.close();

    const db2 = new IskraDb(name);
    const id2 = await loadOrCreateIdentity(db2);
    const all = await new DexieBag(db2).all();
    expect(all.map((e) => e.id)).toEqual([ev.id]);
    expect(all[0]!.own).toBe(true);
    expect(toHex(all[0]!.raw)).toBe(toHex(ev.raw));
    // W-02.1: ten sam klucz przed i po restarcie
    expect(id2.publicKeyHex).toBe(id1.publicKeyHex);
    expect(all[0]!.author).toBe(id2.publicKeyHex);
  });

  it('W-02.1: klucz powstaje przy pierwszym uruchomieniu, różne telefony mają różne klucze', async () => {
    const a = await loadOrCreateIdentity(new IskraDb(uniqueDb('id')));
    const b = await loadOrCreateIdentity(new IskraDb(uniqueDb('id')));
    expect(a.publicKeyHex).toMatch(/^[0-9a-f]{64}$/);
    expect(a.publicKeyHex).not.toBe(b.publicKeyHex);
  });

  it('W-05.2: „Cofnij” w oknie usuwa zdarzenie; wstrzymane nie idzie do meshu ani do węzła', async () => {
    const a = await phone('A');
    const ev = await own(a, T0, 'SOS', T0 + 5_000);
    expect(await a.bag.forMesh(T0 + 1_000)).toHaveLength(0);
    expect(await a.bag.forNode(T0 + 1_000)).toHaveLength(0);
    expect(await a.bag.nextHoldEnd(T0)).toBe(T0 + 5_000);
    expect(await a.bag.undo(ev.id, T0 + 4_000)).toBe(true);
    expect(await a.bag.all()).toHaveLength(0);
  });

  it('W-05.2: po upływie okna „Cofnij” nie działa, a zdarzenie idzie do rozsyłania', async () => {
    const a = await phone('A');
    const ev = await own(a, T0, 'SOS', T0 + 5_000);
    expect(await a.bag.undo(ev.id, T0 + 5_000)).toBe(false);
    expect((await a.bag.forMesh(T0 + 5_000)).map((e) => e.id)).toEqual([ev.id]);
  });

  it('cudzego zdarzenia nie da się cofnąć', async () => {
    const a = await phone('A');
    const b = await phone('B');
    const ev = await own(a, T0);
    await ingest({ raw: ev.raw, via: 'mesh', hops: 1, now: T0 }, b.bag, b.opts);
    expect(await b.bag.undo(ev.id, T0)).toBe(false);
  });

  it('limit torby: SOS i własne nie wypadają, cudze zgłoszenia tak', async () => {
    const me = await phone('me');
    const bag = new DexieBag(new IskraDb(uniqueDb('lim')), { maxEvents: 3 });
    const opts = { ...me.opts, limits: false as const };
    const others = [generateKeyPair(), generateKeyPair(), generateKeyPair()];
    const sos = createEvent({ secretKey: others[0]!.secretKey, type: 'SOS', ts: T0, data: { noLocation: true } });
    await ingest({ raw: sos.raw, via: 'mesh', hops: 1, now: T0 }, bag, opts);
    for (let i = 0; i < 4; i++) {
      const h = createEvent({ secretKey: others[1 + (i % 2)]!.secretKey, type: 'HAZARD', ts: T0 + i, data: hazardData({ category: 'flood' }) });
      await ingest({ raw: h.raw, via: 'mesh', hops: 1, now: T0 }, bag, opts);
    }
    const all = await bag.all();
    expect(all).toHaveLength(3);
    expect(all[0]!.id).toBe(sos.id);
  });

  it('kolejność wysyłki: SOS przed zgłoszeniem', async () => {
    const a = await phone('A');
    const h = await own(a, T0, 'HAZARD');
    const s = await own(a, T0 + 1, 'SOS');
    expect((await a.bag.forMesh(T0 + 10)).map((e) => e.id)).toEqual([s.id, h.id]);
  });
});
