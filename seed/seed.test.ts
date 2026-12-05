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
