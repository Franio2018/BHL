// Wybór implementacji warstwy mesh. Do czasu gotowości A2 (torba w Dexie + wtyczka `Nearby`,
// a w MVP wtyczka `Mesh`) UI działa na atrapie z prawdziwymi zdarzeniami z `core/`.
import { trustedSet, type NodesFile } from '@iskra/core';
import nodes from '../../../seed/nodes.json';
import { FakeMesh } from './fake-mesh.ts';
import type { Fix, MeshApi } from './mesh.ts';
import { httpTransport } from './node-http.ts';

export const trustedNodes = trustedSet(nodes as NodesFile);
// Tylko `npm run dev`: dodatkowy zaufany węzeł (np. węzeł na kluczu testowym na laptopie dewelopera).
if (import.meta.env.DEV && import.meta.env.VITE_ISKRA_DEV_NODE) trustedNodes.add(String(import.meta.env.VITE_ISKRA_DEV_NODE).toLowerCase());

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

/** Adres węzła na sztywno (PLAN.md, pkt 0.2): ustawienie, zmienna builda albo w dev ten sam host. */
export const nodeUrl: string | undefined =
  localStorage.getItem('iskra.ui.nodeUrl') ?? import.meta.env.VITE_ISKRA_NODE ?? (import.meta.env.DEV ? `http://${location.hostname}:5080` : undefined);

// Atrapa sama oddaje torbę co 10 s (jak W-17.1). Z warstwą A2 ten blok znika.
if (nodeUrl) {
  const send = httpTransport(nodeUrl);
  const loop = () => void fakeMesh.syncWith(send);
  loop();
  setInterval(loop, 10_000);
}

if (import.meta.env.DEV) void import('./dev.ts').then((d) => d.installDevTools(fakeMesh));
