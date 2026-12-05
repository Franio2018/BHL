import { describe, expect, it } from 'vitest';
import { FakeMesh, memoryKV } from '../src/api/fake-mesh.ts';

const trusted = new Set<string>();

describe('FakeMesh (atrapa torby)', () => {
  it('klucz powstaje przy pierwszym uruchomieniu i przetrwa restart (W-02.1)', async () => {
    const kv = memoryKV();
    const a = new FakeMesh({ kv, trustedNodes: trusted });
    const b = new FakeMesh({ kv, trustedNodes: trusted });
    expect((await a.identity()).publicKey).toBe((await b.identity()).publicKey);
  });

  it('zgłoszenie jest w torbie po restarcie (W-05.3, W-06.5)', async () => {
    const kv = memoryKV();
    const a = new FakeMesh({ kv, trustedNodes: trusted });
    const { id } = await a.publish({ type: 'HAZARD', data: { category: 'fire', noLocation: true } });
    const b = new FakeMesh({ kv, trustedNodes: trusted });
    const bag = await b.bag();
    expect(bag.map((x) => x.event.id)).toEqual([id]);
    expect(bag[0]!.own).toBe(true);
  });

  it('„Cofnij” działa tylko w ciągu 5 s (W-05.2)', async () => {
    let now = 1_800_000_000_000;
    const m = new FakeMesh({ kv: memoryKV(), trustedNodes: trusted, clock: () => now });
    const a = await m.publish({ type: 'SOS', data: { noLocation: true } });
    now += 4_000;
    expect(await m.cancel(a)).toEqual({ ok: true });
    expect(await m.bag()).toEqual([]);
    const b = await m.publish({ type: 'SOS', data: { noLocation: true } });
    now += 5_001;
    expect(await m.cancel(b)).toEqual({ ok: false });
    expect((await m.bag()).length).toBe(1);
  });

  it('cofnięcie zgłoszenia usuwa też moje „Są ranni” do niego', async () => {
    let now = 1_800_000_000_000;
    const m = new FakeMesh({ kv: memoryKV(), trustedNodes: trusted, clock: () => now });
    const h = await m.publish({ type: 'HAZARD', data: { category: 'accident', noLocation: true } });
    const { fromHex } = await import('@iskra/core');
    await m.publish({ type: 'SURVEY', data: { ref: fromHex(h.id), injured: true } });
    now += 1000;
    await m.cancel(h);
    expect(await m.bag()).toEqual([]);
  });

  it('własne zgłoszenie w czasie „Cofnij” nie liczy się do „niosę”', async () => {
    let now = 1_800_000_000_000;
    const m = new FakeMesh({ kv: memoryKV(), trustedNodes: trusted, clock: () => now });
    await m.publish({ type: 'SOS', data: { noLocation: true } });
    expect((await m.status()).carrying).toBe(0);
    now += 6_000;
    expect((await m.status()).carryingSos).toBe(1);
  });
});

describe('kontakt ze sztabem (W-25.1)', () => {
  it('udana synchronizacja ustawia lastAckAt, który przetrwa restart; nieudana go nie zmienia', async () => {
    let now = 1_800_000_000_000;
    const kv = memoryKV();
    const p = new FakeMesh({ kv, trustedNodes: trusted, clock: () => now });
    expect((await p.status()).node.lastAckAt).toBeUndefined();
    await p.syncWith(async () => ({ acks: [], out: [] }));
    const at = now;
    now += 60_000;
    await p.syncWith(async () => Promise.reject(new Error('brak sieci')));
    expect((await p.status()).node).toEqual({ reachable: false, lastAckAt: at });
    const again = new FakeMesh({ kv, trustedNodes: trusted, clock: () => now });
    expect((await again.status()).node.lastAckAt).toBe(at);
  });
});
