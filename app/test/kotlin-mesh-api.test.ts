// Adapter `MeshApi` na wtyczce Kotlina `Mesh`: konwersja bajtów przez most i dekodowanie torby.
import { describe, expect, it } from 'vitest';
import { createEvent, generateKeyPair, hazardData, toPos } from '@iskra/core';
import { KotlinMeshApi, toPluginData, type MeshPlugin, type PluginBagItem } from '../src/mesh/kotlin-mesh-api.ts';
import { bytesToB64 } from '../src/mesh/nearby.ts';

function fakePlugin(items: PluginBagItem[] = []) {
  const calls: Record<string, unknown[]> = {};
  const listeners: Record<string, Array<(x: unknown) => void>> = {};
  let removed = 0;
  const rec = (name: string, arg?: unknown) => ((calls[name] ??= []).push(arg), undefined);
  const p = {
    start: async () => rec('start'),
    stop: async () => rec('stop'),
    identity: async () => ({ publicKey: 'ab' }),
    publish: async (o: unknown) => (rec('publish', o), { id: 'ff', holdUntil: 5 }),
    cancel: async (o: unknown) => (rec('cancel', o), { ok: true }),
    bag: async () => ({ items }),
    snapshots: async () => ({ items: [bytesToB64(new Uint8Array([1, 2, 3]))] }),
    status: async () => ({}) as never,
    setRole: async (o: unknown) => rec('setRole', o),
    setNodeUrl: async (o: unknown) => rec('setNodeUrl', o),
    checkPermissions: async () => ({ nearby: 'granted', location: 'prompt' }) as const,
    requestPermissions: async (o: unknown) => (rec('requestPermissions', o), { nearby: 'granted', location: 'granted' }) as never,
    battery: async () => ({ level: 42 }),
    lastFix: async () => ({}),
    addListener: async (e: string, fn: (x: unknown) => void) => {
      (listeners[e] ??= []).push(fn);
      return { remove: async () => void removed++ };
    },
  } as unknown as MeshPlugin;
  return { p, calls, emit: (e: string, x?: unknown) => listeners[e]?.forEach((f) => f(x)), removed: () => removed };
}

describe('KotlinMeshApi', () => {
  it('toPluginData: bajty → {$bytes: hex}, ułamek → błąd, undefined pominięte', () => {
    expect(toPluginData({ a: new Uint8Array([0, 255]), b: [1, { c: new Uint8Array([16]) }], d: undefined, e: 'x' })).toEqual({
      a: { $bytes: '00ff' },
      b: [1, { c: { $bytes: '10' } }],
      e: 'x',
    });
    expect(() => toPluginData({ lat: 52.1 })).toThrow(/całkowite/);
  });

  it('publish przekazuje typ i treść po konwersji, zwraca id', async () => {
    const f = fakePlugin();
    const api = new KotlinMeshApi(f.p);
    const data = hazardData({ category: 'fire', pos: toPos(52.2297, 21.0122, 12, 1_765_000_000_000) });
    expect(await api.publish({ type: 'HAZARD', data })).toEqual({ id: 'ff' });
    expect(f.calls.publish).toEqual([{ type: 'HAZARD', data: toPluginData(data) }]);
  });

  it('bag dekoduje raw z base64 do zdarzenia; pola opcjonalne tylko gdy są', async () => {
    const key = generateKeyPair();
    const ev = createEvent({ secretKey: key.secretKey, type: 'HAZARD', ts: 1_765_000_000_000, data: hazardData({ category: 'flood' }) });
    const f = fakePlugin([
      { raw: bytesToB64(ev.raw), hops: 2, via: 'mesh', own: false, relayedTo: 3 },
      { raw: bytesToB64(ev.raw), hops: 0, via: 'self', own: true, holdUntil: 9, deliveredAt: 7 },
    ]);
    const [a, b] = await new KotlinMeshApi(f.p).bag();
    expect(a.event.id).toBe(ev.id);
    expect(a.event.type).toBe('HAZARD');
    expect(a).toMatchObject({ hops: 2, via: 'mesh', own: false, relayedTo: 3 });
    expect('holdUntil' in a).toBe(false);
    expect(b).toMatchObject({ own: true, holdUntil: 9, deliveredAt: 7 });
  });

  it('snapshots, bateria, zgody, adres węzła', async () => {
    const f = fakePlugin();
    const api = new KotlinMeshApi(f.p);
    expect(await api.snapshots()).toEqual([new Uint8Array([1, 2, 3])]);
    expect(await api.battery()).toBe(42);
    expect(await api.permissions()).toEqual({ nearby: 'granted', location: 'prompt' });
    await api.requestPermissions({ kinds: ['battery'] });
    expect(f.calls.requestPermissions).toEqual([{ kinds: ['battery'] }]);
    await api.setNodeUrl(null);
    expect(f.calls.setNodeUrl).toEqual([{ url: null }]);
  });

  it('lastFix: wtyczka bez fixa → zapas z WebView', async () => {
    const fix = { lat: 52, lon: 21, accuracy: 10, ts: 1 };
    expect(await new KotlinMeshApi(fakePlugin().p, { fix: () => fix }).lastFix()).toEqual(fix);
    expect(await new KotlinMeshApi(fakePlugin().p).lastFix()).toBeUndefined();
  });

  it('onChange: zdarzenia bag i status, wyrejestrowanie zdejmuje oba', async () => {
    const f = fakePlugin();
    const seen: string[] = [];
    const off = new KotlinMeshApi(f.p).onChange((w) => seen.push(w));
    await Promise.resolve();
    f.emit('bag');
    f.emit('status');
    expect(seen).toEqual(['bag', 'status']);
    off();
    await new Promise((r) => setTimeout(r, 0));
    expect(f.removed()).toBe(2);
  });

  it('nearbySos: raw z base64 do bajtów', async () => {
    const f = fakePlugin();
    const got: Uint8Array[] = [];
    new KotlinMeshApi(f.p, { onNearbySos: (r) => got.push(r) });
    await Promise.resolve();
    f.emit('nearbySos', { raw: bytesToB64(new Uint8Array([9])) });
    expect(got).toEqual([new Uint8Array([9])]);
  });
});
