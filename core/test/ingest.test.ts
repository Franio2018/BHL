import { describe, expect, it } from 'vitest';
import ack from '../../testvectors/ack.json' with { type: 'json' };
import keys from '../../testvectors/keys.json' with { type: 'json' };
import {
  MemoryBag, createEvent, equalBytes, fromHex, ingest, publicKeyOf, sosData, toHex, hazardData, shortId,
  type IngestOptions,
} from '../src/index.ts';

const sk = (k: string) => fromHex((keys.keys as Record<string, string>)[k]!);
const pk = (k: string) => toHex(publicKeyOf(sk(k)));

async function bagFromVector() {
  const bag = new MemoryBag();
  const opts: IngestOptions = { trustedNodes: new Set(ack.trustedNodes), self: ack.self };
  for (const b of ack.bagStart) await ingest({ raw: fromHex(b.wire), via: b.via as 'mesh', hops: b.hops, now: b.now }, bag, opts);
  return { bag, opts };
}

describe('ack.json: potwierdzenia na telefonie (W-55.1)', () => {
  for (const c of ack.phone) {
    it(c.name, async () => {
      const { bag, opts } = await bagFromVector();
      const results: string[] = [];
      for (const s of c.steps) {
        const r = await ingest({ raw: fromHex(s.wire), via: s.via as 'mesh', hops: s.hops, now: ack.now }, bag, opts);
        results.push(r.status === 'rejected' ? `rejected:${r.reason}` : r.status);
      }
      expect(results).toEqual(c.expect.results);
      const got = [...bag.entries.values()]
        .map((e) => ({ id: e.id, own: e.own, delivered: e.deliveredAt !== undefined }))
        .sort((x, y) => (x.id < y.id ? -1 : 1));
      expect(got).toEqual(c.expect.bag);
      expect([...bag.tombstones.keys()].sort()).toEqual(c.expect.tombstones);
      expect(bag.forNode().map((e) => e.id)).toEqual(c.expect.forNode);
      // W-17.4: telefon nie oddaje węzłowi NODE_ACK ani ASSIGN
      expect(bag.forNode().some((e) => e.type === 'NODE_ACK' || e.type === 'ASSIGN')).toBe(false);
    });
  }
});

describe('Ingest', () => {
  const now = 1765004440000;
  const opts: IngestOptions = { trustedNodes: new Set([pk('node')]) };

  it('zdarzenie po 3 przeskokach ma bajty raw identyczne z oryginałem (W-K3)', async () => {
    const original = createEvent({ secretKey: sk('residentA'), type: 'SOS', ts: now, data: sosData({ battery: 9 }) });
    const phones = [new MemoryBag(), new MemoryBag(), new MemoryBag()];
    let raw = original.raw;
    let hops = 0;
    for (const bag of phones) {
      const r = await ingest({ raw: raw.slice(), via: 'mesh', hops: hops + 1, now }, bag, opts);
      expect(r.status).toBe('accepted');
      const entry = bag.get(original.id)!;
      raw = entry.raw;
      hops = entry.hops;
    }
    expect(hops).toBe(3);
    expect(equalBytes(raw, original.raw)).toBe(true);
  });

  it('duplikat: zapisany raz, hops = min', async () => {
    const bag = new MemoryBag();
    const e = createEvent({ secretKey: sk('residentA'), type: 'HAZARD', ts: now, data: hazardData({ category: 'fire' }) });
    expect((await ingest({ raw: e.raw, via: 'mesh', hops: 4, now }, bag, opts)).status).toBe('accepted');
    expect((await ingest({ raw: e.raw, via: 'mesh', hops: 2, now }, bag, opts)).status).toBe('duplicate');
    expect(bag.entries.size).toBe(1);
    expect(bag.get(e.id)!.hops).toBe(2);
  });

  it('zmieniony bajt → odrzucenie z powodem bad_signature (W-30.1)', async () => {
    const bag = new MemoryBag();
    const e = createEvent({ secretKey: sk('residentA'), type: 'SOS', ts: now, data: sosData({ battery: 9 }) });
    const forged = e.raw.slice();
    forged[forged.length - 70]! ^= 1;
    const r = await ingest({ raw: forged, via: 'mesh', now }, bag, opts);
    expect(r).toMatchObject({ status: 'rejected', reason: 'bad_signature' });
    expect(bag.entries.size).toBe(0);
  });

  it('NODE_ACK i ASSIGN spoza listy odrzucone, z listy przyjęte (W-55.1)', async () => {
    const bag = new MemoryBag();
    const target = createEvent({ secretKey: sk('residentA'), type: 'SOS', ts: now, data: sosData() });
    await ingest({ raw: target.raw, via: 'mesh', hops: 1, now }, bag, opts);
    for (const [key, status] of [['rogue', 'rejected'], ['node', 'accepted']] as const) {
      const a = createEvent({ secretKey: sk(key), type: 'ASSIGN', ts: now, data: { ref: fromHex(target.id), team: new Uint8Array(8) } });
      const k = createEvent({ secretKey: sk(key), type: 'NODE_ACK', ts: now + 1, data: { ids: [shortId(target.id)] } });
      expect((await ingest({ raw: a.raw, via: 'mesh', now }, bag, opts)).status).toBe(status);
      expect((await ingest({ raw: k.raw, via: 'mesh', now }, bag, opts)).status).toBe(status);
    }
    expect(bag.get(target.id)).toBeUndefined(); // cudze SOS potwierdzone przez zaufany węzeł
  });

  it('limit autora: najwyżej 5 SOS na godzinę; zaufany węzeł i własne bez limitu', async () => {
    const bag = new MemoryBag();
    const statuses: string[] = [];
    for (let i = 0; i < 7; i++) {
      const e = createEvent({ secretKey: sk('residentB'), type: 'SOS', ts: now + i, data: sosData() });
      statuses.push((await ingest({ raw: e.raw, via: 'mesh', now }, bag, opts)).status);
    }
    expect(statuses.filter((s) => s === 'accepted')).toHaveLength(5);
    const own = new MemoryBag();
    for (let i = 0; i < 7; i++) {
      const e = createEvent({ secretKey: sk('residentA'), type: 'SOS', ts: now + i, data: sosData() });
      expect((await ingest({ raw: e.raw, via: 'self', now }, own, { ...opts, self: pk('residentA') })).status).toBe('accepted');
    }
  });

  it('POINT i TEAM nie trafiają do torby telefonu, a na węźle tak (W-31.1)', async () => {
    const team = createEvent({ secretKey: sk('residentA'), type: 'TEAM', ts: now, data: { name: 'OSP' } });
    expect((await ingest({ raw: team.raw, via: 'mesh', now }, new MemoryBag(), opts)).status).toBe('ignored');
    expect((await ingest({ raw: team.raw, via: 'node', now }, new MemoryBag(), { ...opts, mode: 'node' })).status).toBe('accepted');
  });

  it('SURVEY.injured podnosi klasę zgłoszenia do 1', async () => {
    const bag = new MemoryBag();
    const hz = createEvent({ secretKey: sk('residentA'), type: 'HAZARD', ts: now, data: hazardData({ category: 'collapse' }) });
    const sv = createEvent({ secretKey: sk('residentA'), type: 'SURVEY', ts: now + 1, data: { ref: fromHex(hz.id), injured: true } });
    await ingest({ raw: hz.raw, via: 'mesh', now }, bag, opts);
    expect(bag.get(hz.id)!.prio).toBe(3);
    await ingest({ raw: sv.raw, via: 'mesh', now }, bag, opts);
    expect(bag.get(hz.id)!.prio).toBe(1);
    expect(bag.get(sv.id)!.prio).toBe(0);
  });

  it('limit torby: SOS nie wypada', async () => {
    const bag = new MemoryBag({ maxEvents: 3 });
    const o = { ...opts, limits: false as const };
    const sos = createEvent({ secretKey: sk('residentB'), type: 'SOS', ts: now - 10_000, data: sosData() });
    await ingest({ raw: sos.raw, via: 'mesh', now }, bag, o);
    for (let i = 0; i < 5; i++) {
      const e = createEvent({ secretKey: sk('residentB'), type: 'HAZARD', ts: now + i, data: hazardData({ category: 'gas' }) });
      await ingest({ raw: e.raw, via: 'mesh', now }, bag, o);
    }
    expect(bag.entries.size).toBe(3);
    expect(bag.get(sos.id)).toBeDefined();
  });
});
