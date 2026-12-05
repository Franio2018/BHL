// Cienka wtyczka `Nearby` (Kotlin: app/android/.../NearbyPlugin.kt; PLAN.md, pkt 0.2).
// Kotlin tylko odkrywa, łączy (bez kliknięcia) i przenosi bajty. Logika sesji jest w TS (gossip.ts).
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export const SERVICE_ID = 'pl.jjboss.iskra.mesh.v1';

export type EndpointEvent = { endpointId: string; name: string };
export type BytesEvent = { endpointId: string; data: string /* base64 */ };
export type NearbyStateEvent = { advertising: boolean; discovering: boolean; found: number; pending: number; connected: number };
export type NearbyLogEvent = { msg: string };

export type NearbyPermissions = {
  /** Wszystkie zgody potrzebne na tej wersji Androida są dane. */
  granted: boolean;
  /** Brakujące zgody (nazwy z `android.permission.*`). */
  missing: string[];
};

export interface NearbyPlugin {
  /** Ogłaszaj i szukaj stale (jeden tryb w DEMO). `name` = losowy identyfikator sesji. */
  start(o: { serviceId: string; name: string }): Promise<void>;
  stop(): Promise<void>;
  send(o: { endpointId: string; data: string }): Promise<void>;
  disconnect(o: { endpointId: string }): Promise<void>;
  /** Ekran nie gaśnie, póki aplikacja jest na wierzchu (W-J2.1). */
  setKeepAwake(o: { on: boolean }): Promise<void>;
  checkPermissions(): Promise<NearbyPermissions>;
  requestPermissions(): Promise<NearbyPermissions>;

  addListener(e: 'found' | 'lost' | 'connected' | 'disconnected', fn: (ev: EndpointEvent) => void): Promise<PluginListenerHandle>;
  addListener(e: 'bytes', fn: (ev: BytesEvent) => void): Promise<PluginListenerHandle>;
  addListener(e: 'state', fn: (ev: NearbyStateEvent) => void): Promise<PluginListenerHandle>;
  addListener(e: 'log', fn: (ev: NearbyLogEvent) => void): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}

/** W przeglądarce (`npm run dev`) wtyczki nie ma: atrapa bez sąsiadów, żeby UI działało. */
class WebNearby implements NearbyPlugin {
  async start(): Promise<void> {}
  async stop(): Promise<void> {}
  async send(): Promise<void> {}
  async disconnect(): Promise<void> {}
  async setKeepAwake(): Promise<void> {}
  async checkPermissions(): Promise<NearbyPermissions> {
    return { granted: true, missing: [] };
  }
  async requestPermissions(): Promise<NearbyPermissions> {
    return { granted: true, missing: [] };
  }
  async addListener(): Promise<PluginListenerHandle> {
    return { remove: async () => {} };
  }
  async removeAllListeners(): Promise<void> {}
}

export const Nearby = registerPlugin<NearbyPlugin>('Nearby', { web: () => new WebNearby() });

// ── base64 (most Capacitora przenosi JSON) ───────────────────────────────────
export function bytesToB64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export function b64ToBytes(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
