// Całość DEMO bez telefonów: dwa obiekty `Mesh` + atrapa wtyczki Nearby (most bajtów w pamięci).
import { describe, expect, it } from 'vitest';
import { hazardData, sosData } from '@iskra/core';
import { Mesh } from '../src/mesh/mesh.ts';
import type { NearbyPermissions, NearbyPlugin } from '../src/mesh/nearby.ts';
import { uniqueDb } from './helpers.ts';

type Fn = (e: any) => void;

class FakeNearby implements NearbyPlugin {
  listeners = new Map<string, Set<Fn>>();
  peers = new Map<string, FakeNearby>(); // endpointId → druga strona
  keepAwake = false;
  started = false;
  readonly id: string;
  constructor(id: string) {
    this.id = id;
  }
  emit(e: string, ev: unknown) {
    for (const fn of this.listeners.get(e) ?? []) fn(ev);
  }
  async start() {
    this.started = true;
  }
  async stop() {
    this.started = false;
  }
  async send(o: { endpointId: string; data: string }) {
    const peer = this.peers.get(o.endpointId);
    setTimeout(() => peer?.emit('bytes', { endpointId: this.id, data: o.data }), 1);
  }
  async disconnect() {}
  async setKeepAwake(o: { on: boolean }) {
    this.keepAwake = o.on;
  }
  async checkPermissions(): Promise<NearbyPermissions> {
    return { granted: true, missing: [] };
  }
  async requestPermissions(): Promise<NearbyPermissions> {
    return { granted: true, missing: [] };
  }
  async addListener(e: string, fn: Fn) {
    if (!this.listeners.has(e)) this.listeners.set(e, new Set());
    this.listeners.get(e)!.add(fn);
    return { remove: async () => void this.listeners.get(e)!.delete(fn) };
  }
  async removeAllListeners() {
    this.listeners.clear();
  }
}

function link(a: FakeNearby, b: FakeNearby) {
  a.peers.set(b.id, b);
  b.peers.set(a.id, a);
  a.emit('connected', { endpointId: b.id, name: b.id });
  b.emit('connected', { endpointId: a.id, name: a.id });
}
function unlink(a: FakeNearby, b: FakeNearby) {
  a.peers.delete(b.id);
  b.peers.delete(a.id);
  a.emit('disconnected', { endpointId: b.id, name: b.id });
  b.emit('disconnected', { endpointId: a.id, name: a.id });
}

const noNode = async () => {
  throw new Error('brak węzła');
};

async function mkMesh(id: string, holdMs = 50) {
  const plugin = new FakeNearby(id);
  const mesh = await Mesh.open({ dbName: uniqueDb(id), plugin, fetch: noNode, holdMs, syncIntervalMs: 60_000, name: id, quiet: true });
  await mesh.start();
  return { mesh, plugin };
}

const waitFor = async (cond: () => Promise<boolean>, ms = 2_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('nie doczekano się');
};

describe('Mesh (DEMO) na atrapie Nearby', () => {
  it('UC-3: zgłoszenie z A samo trafia na połączonego B, z 1 przeskokiem; keepAwake włączone', async () => {
    const A = await mkMesh('A');
    const B = await mkMesh('B');
    expect(A.plugin.keepAwake).toBe(true);
    expect(A.plugin.started).toBe(true);
    link(A.plugin, B.plugin);
    const item = await A.mesh.publish('HAZARD', hazardData({ category: 'accident' }));
    expect(item.own).toBe(true);
    expect(item.holdUntil).toBeDefined();
    await waitFor(async () => (await B.mesh.list()).some((e) => e.id === item.id));
    const onB = (await B.mesh.list()).find((e) => e.id === item.id)!;
    expect(onB.hops).toBe(1);
    expect(onB.via).toBe('mesh');
    expect(onB.own).toBe(false);
    expect(B.mesh.status().carrying).toBe(1);
    expect(B.mesh.status().neighbors.map((n) => n.name)).toEqual(['A']);
    await A.mesh.stop();
    await B.mesh.stop();
  });

  it('UC-2: „Cofnij” w oknie: sąsiad niczego nie dostaje', async () => {
    const A = await mkMesh('A', 300);
    const B = await mkMesh('B', 300);
    link(A.plugin, B.plugin);
    const item = await A.mesh.publish('SOS', sosData());
    expect(await A.mesh.undo(item.id)).toBe(true);
    await new Promise((r) => setTimeout(r, 500));
    expect(await B.mesh.list()).toHaveLength(0);
    expect(await A.mesh.list()).toHaveLength(0);
    await A.mesh.stop();
    await B.mesh.stop();
  });

  it('telefony, które dopiero się zobaczyły, wymieniają braki; po rozłączeniu i powrocie znowu', async () => {
    const A = await mkMesh('A', 0);
    const B = await mkMesh('B', 0);
    const a1 = await A.mesh.publish('HAZARD', hazardData({ category: 'fire' }));
    link(A.plugin, B.plugin);
    await waitFor(async () => (await B.mesh.list()).some((e) => e.id === a1.id));
    unlink(A.plugin, B.plugin);
    expect(B.mesh.status().neighbors).toHaveLength(0);
    const b1 = await B.mesh.publish('SOS', sosData());
    link(A.plugin, B.plugin);
    await waitFor(async () => (await A.mesh.list()).some((e) => e.id === b1.id));
    expect((await A.mesh.list()).find((e) => e.id === b1.id)?.hops).toBe(1);
    await A.mesh.stop();
    await B.mesh.stop();
  });

  it('W-02.1: ten sam klucz po ponownym otwarciu (restart aplikacji)', async () => {
    const name = uniqueDb('restart');
    const m1 = await Mesh.open({ dbName: name, plugin: new FakeNearby('x'), fetch: noNode, quiet: true });
    const item = await m1.publish('HAZARD', hazardData({ category: 'gas' }), { holdMs: 0 });
    const m2 = await Mesh.open({ dbName: name, plugin: new FakeNearby('x'), fetch: noNode, quiet: true });
    expect(m2.self).toBe(m1.self);
    expect((await m2.list()).map((e) => e.id)).toEqual([item.id]);
  });
});
