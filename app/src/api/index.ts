// Wybór implementacji warstwy mesh. Do czasu gotowości A2 (torba w Dexie + wtyczka `Nearby`,
// a w MVP wtyczka `Mesh`) UI działa na atrapie z prawdziwymi zdarzeniami z `core/`.
import { trustedSet, type NodesFile } from '@iskra/core';
import nodes from '../../../seed/nodes.json';
import { FakeMesh } from './fake-mesh.ts';
import type { Fix, MeshApi } from './mesh.ts';

export const trustedNodes = trustedSet(nodes as NodesFile);

// Ostatni fix GPS z przeglądarki (WebView). SOS nie czeka na GPS (W-05.4): bierze to, co jest.
let fix: Fix | undefined;
if (typeof navigator !== 'undefined' && navigator.geolocation) {
  navigator.geolocation.watchPosition(
    (p) => (fix = { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy, ts: p.timestamp }),
    () => undefined,
    { enableHighAccuracy: true, maximumAge: 60_000 },
  );
}

let battery: number | undefined;
type BatteryManagerLike = { level: number; addEventListener(t: string, f: () => void): void };
const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> }) : undefined;
void nav?.getBattery?.().then((b) => {
  const upd = () => (battery = Math.round(b.level * 100));
  upd();
  b.addEventListener('levelchange', upd);
});

export const fakeMesh = new FakeMesh({
  kv: localStorage,
  trustedNodes,
  fix: () => fix,
  battery: () => battery,
});

export const mesh: MeshApi = fakeMesh;

if (import.meta.env.DEV) void import('./dev.ts').then((d) => d.installDevTools(fakeMesh));
