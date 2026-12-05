import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import ack from '../../testvectors/ack.json' with { type: 'json' };
import keys from '../../testvectors/keys.json' with { type: 'json' };
import {
  ackedIds, createEvent, decodeWire, fromHex, hazardData, keyPairFromSecret, MemoryBag, ingest, shortIdHex, sosData,
  toHex, verify, MAX_WIRE_LORA,
} from '@iskra/core';
import { IskraNode } from '../src/node.ts';

const sk = (k: string) => fromHex((keys.keys as Record<string, string>)[k]!);
const nodeKey = keyPairFromSecret(sk('node'));
const T0 = ack.now;
const team = createEvent({ secretKey: sk('residentB'), type: 'TEAM', ts: T0 - 1e6, data: { name: 'OSP Ekipa 1' } });

let open: IskraNode[] = [];
let dirs: string[] = [];
afterEach(() => {
  open.forEach((n) => n.shutdown());
  dirs.forEach((d) => rmSync(d, { recursive: true, force: true }));
  open = [];
  dirs = [];
});

async function mkNode(o: { dbPath?: string; clock?: () => number } = {}) {
  let t = T0;
  const n = await IskraNode.create({ dbPath: o.dbPath ?? ':memory:', key: nodeKey, seed: [team.raw], clock: o.clock ?? (() => (t += 10)) });
  open.push(n);
  return n;
}

describe('ack.json: węzeł nie zapętla potwierdzeń (MODEL_DANYCH.md, pkt 4)', () => {
  it('kroki z wektora', async () => {
    const node = await mkNode();
    const responses: Uint8Array[][] = [];
    for (const step of ack.node.steps) {
      const items = step.send.map((name) => {
        if (name.startsWith('ack:')) {
          const prev = responses[Number(name.slice(4))]!;
          return { raw: prev[0]!, hops: 1 };
        }
        return { raw: fromHex((ack.node.events as Record<string, string>)[name]!), hops: 1 };
      });
      const r = await node.sync(items);
      responses.push(r.acks);
      expect(r.newAcks).toBe(step.expect.newAcks);
      const acked = r.acks.flatMap((a) => ackedIds(decodeWire(a))).sort();
      expect(acked).toEqual([...step.expect.ackFor].sort());
      if ('sameAckAsStep' in step.expect) {
        const prev = responses[step.expect.sameAckAsStep as number]!.map(toHex);
        expect(r.acks.map(toHex)).toEqual(expect.arrayContaining(prev));
      }
    }
  });
});

describe('węzeł', () => {
  const sos = createEvent({ secretKey: sk('residentA'), type: 'SOS', ts: T0, data: sosData({ battery: 8 }) });

  it('to samo zdarzenie wysłane dwa razy jest w bazie raz (W-17.2)', async () => {
    const node = await mkNode();
    await node.sync([{ raw: sos.raw }]);
    await node.sync([{ raw: sos.raw }, { raw: sos.raw }]);
    expect(node.store.all().filter((e) => e.id === sos.id)).toHaveLength(1);
  });

  it('restart węzła nie gubi zdarzeń (W-17.2)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'iskra-'));
    dirs.push(dir);
    const db = join(dir, 'iskra.sqlite');
    const a = await mkNode({ dbPath: db });
    const r1 = await a.sync([{ raw: sos.raw, hops: 2 }]);
    a.shutdown();
    open = open.filter((n) => n !== a);
    const b = await mkNode({ dbPath: db });
    expect(b.store.getEvent(sos.id)).toMatchObject({ hops: 2, via: 'mesh', type: 'SOS' });
    const r2 = await b.sync([{ raw: sos.raw }]);
    expect(r2.newAcks).toBe(0);
    expect(r2.acks.map(toHex)).toEqual(r1.acks.map(toHex));
  });

  it('NODE_ACK podpisany kluczem węzła i przyjmowany przez telefon z listą zaufanych (W-17.3)', async () => {
    const node = await mkNode();
    const r = await node.sync([{ raw: sos.raw }]);
    expect(r.acks).toHaveLength(1);
    const a = decodeWire(r.acks[0]!);
    expect(a.type).toBe('NODE_ACK');
    expect(a.author).toBe(toHex(nodeKey.publicKey));
    expect(verify(a.raw, T0 + 1000, { strict: true }).ok).toBe(true);
    expect(ackedIds(a)).toEqual([shortIdHex(sos.id)]);
    const phone = new MemoryBag();
    const opts = { trustedNodes: new Set([toHex(nodeKey.publicKey)]), self: sos.author };
    await ingest({ raw: sos.raw, via: 'self', now: T0 }, phone, opts);
    expect((await ingest({ raw: a.raw, via: 'node', now: T0 + 1000 }, phone, opts)).status).toBe('accepted');
    expect(phone.get(sos.id)!.deliveredAt).toBeDefined();
  });

  it('więcej niż 16 zdarzeń → kilka NODE_ACK po ≤ 16 id', async () => {
    const node = await mkNode();
    const evs = Array.from({ length: 20 }, (_, i) =>
      createEvent({ secretKey: sk('residentB'), type: 'HAZARD', ts: T0 + i, data: hazardData({ category: 'gas' }) }),
    );
    const r = await node.sync(evs.map((e) => ({ raw: e.raw })));
    expect(r.acks).toHaveLength(2);
    expect(r.acks.flatMap((x) => ackedIds(decodeWire(x)))).toHaveLength(20);
  });

  it('zmieniony bajt → odrzucenie „zły podpis” w tabeli rejects (W-30.1)', async () => {
    const node = await mkNode();
    const forged = sos.raw.slice();
    forged[forged.length - 70]! ^= 1;
    const r = await node.sync([{ raw: forged }]);
    expect(r.rejected).toEqual([[0, 'bad_signature']]);
    expect(r.acks).toHaveLength(0);
    expect(node.status().rejectsByReason).toEqual({ bad_signature: 1 });
    expect(node.rejectsJson()[0]).toMatchObject({ reason: 'bad_signature', label: 'zły podpis' });
  });

  it('fałszywy NODE_ACK i ASSIGN od obcego klucza są odrzucone', async () => {
    const node = await mkNode();
    const fakeAck = createEvent({ secretKey: sk('rogue'), type: 'NODE_ACK', ts: T0, data: { ids: [fromHex(sos.id).slice(0, 8)] } });
    const r = await node.sync([{ raw: fakeAck.raw }]);
    expect(r.rejected).toEqual([[0, 'untrusted_node']]);
  });

  it('ASSIGN: podpis węzła, w dzienniku, w out najbliższej odpowiedzi; z 2 id w also ≤ 220 B (W-38.2)', async () => {
    const node = await mkNode();
    const hz = [0, 1, 2].map((i) => createEvent({ secretKey: sk('residentB'), type: 'HAZARD', ts: T0 + i, data: hazardData({ category: 'fire' }) }));
    await node.sync([{ raw: sos.raw }, ...hz.map((e) => ({ raw: e.raw }))]);
    const a = await node.assign({ ref: hz[0]!.id, team: shortIdHex(team.id), also: [hz[1]!.id, shortIdHex(hz[2]!.id), hz[0]!.id] });
    expect(a.author).toBe(toHex(nodeKey.publicKey));
    expect(a.raw.length).toBeLessThanOrEqual(MAX_WIRE_LORA);
    expect((a.data.also as Uint8Array[]).map(toHex)).toEqual([shortIdHex(hz[1]!.id), shortIdHex(hz[2]!.id)]);
    expect(node.store.getEvent(a.id)?.type).toBe('ASSIGN');
    const r = await node.sync([]);
    expect(r.out.map(toHex)).toEqual([toHex(a.raw)]);
    // ASSIGN od węzła nie jest potwierdzany, gdy telefon go odda
    const back = await node.sync([{ raw: a.raw, hops: 1 }]);
    expect(back.acks).toHaveLength(0);
    expect(back.newAcks).toBe(0);
  });

  it('out zawiera tylko ASSIGN z ostatnich 24 h', async () => {
    let t = T0;
    const node = await mkNode({ clock: () => t });
    await node.sync([{ raw: sos.raw }]);
    await node.assign({ ref: sos.id, team: team.id });
    t += 25 * 3_600_000;
    expect((await node.sync([])).out).toHaveLength(0);
  });

  it('ASSIGN do nieznanego zgłoszenia albo ekipy: błąd', async () => {
    const node = await mkNode();
    await expect(node.assign({ ref: 'ab'.repeat(32), team: team.id })).rejects.toThrow(/nieznane/);
    await node.sync([{ raw: sos.raw }]);
    await expect(node.assign({ ref: sos.id, team: 'cd'.repeat(8) })).rejects.toThrow(/ekipa/);
  });

  it('nowe zdarzenia trafiają do słuchaczy (/ws)', async () => {
    const node = await mkNode();
    const got: string[] = [];
    node.on((m) => m.kind === 'events' && got.push(...m.items.map((x) => String(x.type))));
    await node.sync([{ raw: sos.raw }]);
    expect(got).toEqual(['SOS', 'NODE_ACK']);
  });
});

describe('CLOSE {resolved} od węzła (W-37.6)', () => {
  it('podpisany kluczem węzła, w out, idempotentny, nie potwierdzany', async () => {
    const node = await mkNode();
    const hz = createEvent({ secretKey: sk('residentA'), type: 'HAZARD', ts: T0, data: hazardData({ category: 'fire' }) });
    await node.sync([{ raw: hz.raw }]);
    const c = await node.close({ ref: shortIdHex(hz.id) });
    expect(c.type).toBe('CLOSE');
    expect(c.author).toBe(toHex(nodeKey.publicKey));
    expect(c.data.reason).toBe('resolved');
    expect(toHex(c.data.ref as Uint8Array)).toBe(hz.id);
    expect((await node.close({ ref: hz.id })).id).toBe(c.id);
    const r = await node.sync([{ raw: c.raw, hops: 1 }]);
    expect(r.out.map(toHex)).toContain(toHex(c.raw));
    expect(r.acks).toHaveLength(0);
  });

  it('CLOSE od mieszkańca nie trafia do out', async () => {
    const node = await mkNode();
    const hz = createEvent({ secretKey: sk('residentA'), type: 'HAZARD', ts: T0, data: hazardData({ category: 'fire' }) });
    const own = createEvent({ secretKey: sk('residentA'), type: 'CLOSE', ts: T0 + 1, data: { ref: fromHex(hz.id), reason: 'mistake' } });
    const r = await node.sync([{ raw: hz.raw }, { raw: own.raw }]);
    expect(r.out).toHaveLength(0);
  });
});

describe('migawka resident bez kluczy autorów SOS (W-17.6)', () => {
  it('treść z kluczem autora SOS jest odrzucana przy podpisie', async () => {
    const sos = createEvent({ secretKey: sk('residentA'), type: 'SOS', ts: T0, data: sosData() });
    const node = await IskraNode.create({
      dbPath: ':memory:', key: nodeKey,
      snapshotContent: (events) => ({ points: [], incidents: events.filter((e) => e.type === 'SOS').map((e) => ({ who: e.author })) }),
    });
    open.push(node);
    const r = await node.sync([{ raw: sos.raw }]);
    expect(r.acks).toHaveLength(1); // potwierdzenie mimo błędnej migawki
    expect(r.snap).toBeUndefined();
    expect(() => node.snapshot('resident')).toThrow(/W-17.6/);
    expect(() => node.snapshot('staff')).not.toThrow();
  });
});
