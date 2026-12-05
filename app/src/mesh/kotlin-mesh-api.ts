// `MeshApi` (kontrakt UI A3, app/src/api/mesh.ts) na wtyczce `Mesh` w Kotlinie (MVP, W-J2.3; PLAN.md, pkt 6).
// Torba, podpis, plotka i sync z węzłem są w MeshService; UI nie ma własnej bazy zdarzeń i może zginąć
// razem z WebView bez przerwy w przekazywaniu. Kotlin: app/android/.../plugin/MeshPlugin.kt.
//
// Przełączenie UI (A3, app/src/api/index.ts): na telefonie `new KotlinMeshApi()` zamiast `TsMeshApi`.
// JSON przez most Capacitora nie ma bajtów: bstr w treści idzie jako {"$bytes": hex}, a `raw` jako base64.
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { decodeWire, toHex } from '@iskra/core';
import type { BagItem, Fix, MeshApi, MeshStatus, PermissionKind, PermissionsState, Role } from '../api/mesh.ts';
import { b64ToBytes } from './nearby.ts';

type Publishable = Parameters<MeshApi['publish']>[0]['type'];

export type PluginBagItem = {
  raw: string;
  hops: number;
  via: BagItem['via'];
  own: boolean;
  deliveredAt?: number;
  holdUntil?: number;
  relayedTo?: number;
};

export interface MeshPlugin {
  start(): Promise<void>;
  stop(): Promise<void>;
  identity(): Promise<{ publicKey: string }>;
  publish(o: { type: string; data: Record<string, unknown>; holdMs?: number }): Promise<{ id: string; holdUntil?: number }>;
  cancel(o: { id: string }): Promise<{ ok: boolean }>;
  bag(): Promise<{ items: PluginBagItem[] }>;
  snapshots(): Promise<{ items: string[] }>;
  status(): Promise<MeshStatus>;
  setRole(o: { role: Role }): Promise<void>;
  setNodeUrl(o: { url: string | null }): Promise<void>;
  checkPermissions(): Promise<PermissionsState>;
  requestPermissions(o?: { kinds: PermissionKind[] }): Promise<PermissionsState>;
  battery(): Promise<{ level?: number }>;
  lastFix(): Promise<Partial<Fix>>;
  addListener(e: 'bag' | 'status', fn: () => void): Promise<PluginListenerHandle>;
  addListener(e: 'nearbySos', fn: (ev: { raw: string }) => void): Promise<PluginListenerHandle>;
}

export const MeshNative = registerPlugin<MeshPlugin>('Mesh');

/** Treść zdarzenia do mostu: Uint8Array → {"$bytes": hex}; liczby muszą być całkowite (sprawdza też Kotlin). */
export function toPluginData(v: unknown): unknown {
  if (v instanceof Uint8Array) return { $bytes: toHex(v) };
  if (Array.isArray(v)) return v.map(toPluginData);
  if (typeof v === 'number' && !Number.isSafeInteger(v)) throw new Error(`tylko liczby całkowite w treści zdarzenia: ${v}`);
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) if (x !== undefined) out[k] = toPluginData(x);
    return out;
  }
  return v;
}

export function fromPluginItem(i: PluginBagItem): BagItem {
  return {
    event: decodeWire(b64ToBytes(i.raw)),
    hops: i.hops,
    via: i.via,
    own: i.own,
    ...(i.deliveredAt !== undefined ? { deliveredAt: i.deliveredAt } : {}),
    ...(i.holdUntil !== undefined ? { holdUntil: i.holdUntil } : {}),
    ...(i.relayedTo !== undefined ? { relayedTo: i.relayedTo } : {}),
  };
}

export type KotlinMeshOptions = {
  /** Fix z WebView, dopóki Kotlin nie ma własnego (lastFix z wtyczki ma pierwszeństwo). */
  fix?: () => Fix | undefined;
  onNearbySos?: (raw: Uint8Array) => void;
};

export class KotlinMeshApi implements MeshApi {
  private readonly p: MeshPlugin;
  private readonly o: KotlinMeshOptions;

  constructor(plugin: MeshPlugin = MeshNative, o: KotlinMeshOptions = {}) {
    this.p = plugin;
    this.o = o;
    if (o.onNearbySos) void this.p.addListener('nearbySos', (ev) => o.onNearbySos!(b64ToBytes(ev.raw)));
  }

  start(): Promise<void> {
    return this.p.start();
  }
  permissions(): Promise<PermissionsState> {
    return this.p.checkPermissions();
  }
  requestPermissions(o?: { kinds: PermissionKind[] }): Promise<PermissionsState> {
    return this.p.requestPermissions(o);
  }
  identity(): Promise<{ publicKey: string }> {
    return this.p.identity();
  }
  async publish(o: { type: Publishable; data: Record<string, unknown> }): Promise<{ id: string }> {
    const r = await this.p.publish({ type: o.type, data: toPluginData(o.data) as Record<string, unknown> });
    return { id: r.id };
  }
  cancel(o: { id: string }): Promise<{ ok: boolean }> {
    return this.p.cancel(o);
  }
  async bag(): Promise<BagItem[]> {
    return (await this.p.bag()).items.map(fromPluginItem);
  }
  async snapshots(): Promise<Uint8Array[]> {
    return (await this.p.snapshots()).items.map(b64ToBytes);
  }
  status(): Promise<MeshStatus> {
    return this.p.status();
  }
  setRole(o: { role: Role }): Promise<void> {
    return this.p.setRole(o);
  }
  /** Adres węzła z ustawień albo z QR; `null` = tylko mDNS. */
  setNodeUrl(url: string | null): Promise<void> {
    return this.p.setNodeUrl({ url });
  }
  async lastFix(): Promise<Fix | undefined> {
    const f = await this.p.lastFix();
    if (f.lat !== undefined && f.lon !== undefined && f.accuracy !== undefined && f.ts !== undefined) return f as Fix;
    return this.o.fix?.();
  }
  async battery(): Promise<number | undefined> {
    return (await this.p.battery()).level;
  }
  onChange(cb: (what: 'bag' | 'status') => void): () => void {
    const hs = [this.p.addListener('bag', () => cb('bag')), this.p.addListener('status', () => cb('status'))];
    return () => void Promise.all(hs).then((x) => x.forEach((h) => void h.remove()));
  }
}
