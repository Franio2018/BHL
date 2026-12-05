import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decode } from 'cborg';
import { buildSeedEvents, seedCbor } from './build.ts';
import { MemoryBag, ingest, toHex, verify, decodeWire, trustedSet } from '../core/src/index.ts';

const dir = new URL('./', import.meta.url);
const seed = JSON.parse(readFileSync(new URL('seed.json', dir), 'utf8'));
const key = readFileSync(new URL('seed.key', dir), 'utf8');

describe('dane startowe (W-31.1, W-55.2)', () => {
  const events = buildSeedEvents(seed, key);

  it('POINT i TEAM przechodzą verify ze schematem', () => {
    expect(events.filter((e) => e.type === 'POINT')).toHaveLength(seed.points.length);
    expect(events.filter((e) => e.type === 'TEAM')).toHaveLength(seed.teams.length);
    for (const e of events) expect(verify(e.raw, Date.now(), { strict: true })).toMatchObject({ ok: true });
  });

  it('seed-events.cbor w repo jest aktualny (deterministyczny podpis)', () => {
    const file = new Uint8Array(readFileSync(new URL('seed-events.cbor', dir)));
    expect(toHex(file)).toBe(toHex(seedCbor(events)));
    const raws = decode(file) as Uint8Array[];
    expect(raws.map((r) => decodeWire(r).id)).toEqual(events.map((e) => e.id));
  });

  it('POINT i TEAM nie trafiają do torby telefonu', async () => {
    const bag = new MemoryBag();
    for (const e of events) {
      const r = await ingest({ raw: e.raw, via: 'node', now: Date.now() }, bag, { trustedNodes: new Set() });
      expect(r.status).toBe('ignored');
    }
    expect(bag.entries.size).toBe(0);
  });

  it('nodes.json ma tylko klucze publiczne (64 hex)', () => {
    const nodes = JSON.parse(readFileSync(new URL('nodes.json', dir), 'utf8'));
    expect(nodes.nodes.length).toBeGreaterThan(0);
    for (const n of nodes.nodes) expect(n.publicKey).toMatch(/^[0-9a-f]{64}$/);
    expect(trustedSet(nodes).size).toBe(nodes.nodes.length);
    expect(Object.keys(nodes.nodes[0]).sort()).toEqual(['name', 'publicKey']);
  });
});

describe('szpital polowy (WYMAGANIA.md, sekcja N, pkt 3)', () => {
  it('jest w seed.json jako shelter z agregatem i w prognozie czerwony (< 12 h)', () => {
    const h = seed.points.find((p: { name: string }) => p.name.startsWith('Szpital polowy'));
    expect(h).toMatchObject({ kind: 'shelter', generator: true });
    expect(h.stock.meds).toBeGreaterThan(0);
    // LOGIKA.md, pkt 6: woda 3 l/os./dobę, żywność 1 racja/os./dobę, paliwo 2 l/h
    const hours = Math.min((h.stock.water / (3 * h.people)) * 24, (h.stock.food / h.people) * 24, h.stock.fuel / 2);
    expect(hours).toBeLessThan(12);
  });
});

describe('migawka startowa w APK (W-01.5)', () => {
  it('seed-snapshot.cbor: podpis zaufanego węzła, widok resident, wszystkie punkty z seed.json', async () => {
    const { verifySnapshot } = await import('../core/src/index.ts');
    const raw = new Uint8Array(readFileSync(new URL('seed-snapshot.cbor', dir)));
    const nodes = JSON.parse(readFileSync(new URL('nodes.json', dir), 'utf8'));
    const r = verifySnapshot(raw, { trustedNodes: trustedSet(nodes), now: Date.now() });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.snapshot.view).toBe('resident');
    expect(r.snapshot.gen).toBe(seed.ts);
    const names = (r.snapshot.points as { name: string }[]).map((p) => p.name).sort();
    expect(names).toEqual(seed.points.map((p: { name: string }) => p.name).sort());
  });
});
