// Prawdziwa warstwa mesh A2 za kontraktem UI `MeshApi` A3.
import { describe, expect, it } from 'vitest';
import { fromHex, hazardData } from '@iskra/core';
import { Mesh } from '../src/mesh/mesh.ts';
import { TsMeshApi, lazyMeshApi, toPermissionsState } from '../src/mesh/mesh-api.ts';
import type { NearbyPlugin } from '../src/mesh/nearby.ts';
import { uniqueDb } from './helpers.ts';

const plugin = {
  start: async () => {},
  stop: async () => {},
  send: async () => {},
  disconnect: async () => {},
  setKeepAwake: async () => {},
  checkPermissions: async () => ({ granted: false, missing: ['android.permission.BLUETOOTH_SCAN'] }),
  requestPermissions: async () => ({ granted: true, missing: [] }),
  addListener: async () => ({ remove: async () => {} }),
  removeAllListeners: async () => {},
} as unknown as NearbyPlugin;

const noNode = async () => {
  throw new Error('brak węzła');
};

async function api() {
  const m = await Mesh.open({ dbName: uniqueDb('api'), plugin, fetch: noNode, quiet: true });
  return new TsMeshApi(m);
}

describe('TsMeshApi', () => {
  it('zgody: brak Bluetooth → nearby „prompt”, po prośbie bez zgody → „denied”', () => {
    expect(toPermissionsState({ granted: false, missing: ['android.permission.BLUETOOTH_SCAN'] })).toEqual({ location: 'granted', nearby: 'prompt' });
    expect(toPermissionsState({ granted: false, missing: ['android.permission.ACCESS_FINE_LOCATION'] }, true)).toEqual({ location: 'denied', nearby: 'granted' });
    expect(toPermissionsState({ granted: true, missing: [] })).toEqual({ location: 'granted', nearby: 'granted' });
  });

  it('publish zapisuje w torbie przed powrotem; SOS i HAZARD mają okno „Cofnij”', async () => {
    const a = await api();
    const { id } = await a.publish({ type: 'HAZARD', data: hazardData({ category: 'fire' }) });
    const bag = await a.bag();
    expect(bag.map((b) => b.event.id)).toEqual([id]);
    expect(bag[0]!.own).toBe(true);
    expect(bag[0]!.holdUntil).toBeGreaterThan(Date.now());
  });

  it('„Cofnij” zgłoszenia usuwa też „Są ranni” (SURVEY z ref), który czekał razem z nim', async () => {
    const a = await api();
    const { id } = await a.publish({ type: 'HAZARD', data: hazardData({ category: 'accident' }) });
    const s = await a.publish({ type: 'SURVEY', data: { ref: fromHex(id), injured: true } });
    const survey = (await a.bag()).find((b) => b.event.id === s.id)!;
    expect(survey.holdUntil).toBeDefined();
    expect((await a.cancel({ id })).ok).toBe(true);
    expect(await a.bag()).toHaveLength(0);
  });

  it('status: liczniki i łącza; bez węzła „node” nieosiągalny', async () => {
    const a = await api();
    const st = await a.status();
    expect(st.node.reachable).toBe(false);
    expect(st.links.map((l) => l.name)).toEqual(['mesh', 'node']);
    expect(st.counters).toEqual({ received: 0, sent: 0, rejected: 0 });
  });

  it('lazyMeshApi: wywołania i onChange czekają na otwarcie torby', async () => {
    const a = await api();
    let resolve!: (x: TsMeshApi) => void;
    const lazy = lazyMeshApi(new Promise((r) => (resolve = r)));
    const changes: string[] = [];
    lazy.onChange((w) => changes.push(w));
    const pub = lazy.publish({ type: 'HAZARD', data: hazardData({ category: 'gas' }) });
    resolve(a);
    await pub;
    await new Promise((r) => setTimeout(r, 20));
    expect(changes).toContain('bag');
    expect(await lazy.bag()).toHaveLength(1);
    expect((await lazy.permissions()).nearby).toBe('prompt');
  });
});
