// Wybór implementacji warstwy mesh:
//   telefon (Capacitor): prawdziwa warstwa A2 (torba w Dexie + wtyczka `Nearby` + sync z węzłem),
//   przeglądarka (`npm run dev`): atrapa z prawdziwymi zdarzeniami z `core/` i narzędziami deweloperskimi.
// Od MVP: adapter na wtyczkę `Mesh` (Kotlin).
import { Capacitor } from '@capacitor/core';
import { trustedSet, type NodesFile } from '@iskra/core';
import { DEFAULT_NODE_URL, Mesh } from '../mesh/mesh.ts';
import { TsMeshApi, lazyMeshApi } from '../mesh/mesh-api.ts';
import nodes from '../../../seed/nodes.json';
import { FakeMesh } from './fake-mesh.ts';
import type { Fix, MeshApi } from './mesh.ts';
import { httpTransport } from './node-http.ts';

export const trustedNodes = trustedSet(nodes as NodesFile);
// Tylko `npm run dev`: dodatkowy zaufany węzeł (np. węzeł na kluczu testowym na laptopie dewelopera).
if (import.meta.env.DEV && import.meta.env.VITE_ISKRA_DEV_NODE) trustedNodes.add(String(import.meta.env.VITE_ISKRA_DEV_NODE).toLowerCase());

// Ostatni fix GPS z przeglądarki (WebView). SOS nie czeka na GPS (W-05.4): bierze to, co jest.
let fix: Fix | undefined;
let gpsWatch: number | undefined;
/**
 * (Ponowny) start obserwacji GPS. Przy pierwszym uruchomieniu odmowa zgody kończy obserwację,
 * a zgoda przychodzi dopiero w kreatorze: App woła to jeszcze raz po kreatorze (audyt UI, W3).
 */
export function watchGps(): void {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return;
  if (gpsWatch !== undefined) navigator.geolocation.clearWatch(gpsWatch);
  gpsWatch = navigator.geolocation.watchPosition(
    (p) => (fix = { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy, ts: p.timestamp }),
    () => undefined,
    { enableHighAccuracy: true, maximumAge: 60_000 },
  );
}
watchGps();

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

/** Na telefonie działa prawdziwa warstwa mesh A2. */
export const native = Capacitor.isNativePlatform();

/** Adres węzła na sztywno (PLAN.md, pkt 0.2): ustawienie, zmienna builda albo w dev ten sam host. */
export const nodeUrl: string | undefined =
  localStorage.getItem('iskra.ui.nodeUrl') ??
  import.meta.env.VITE_ISKRA_NODE ??
  import.meta.env.VITE_NODE_URL ??
  (import.meta.env.DEV ? `http://${location.hostname}:5080` : native ? DEFAULT_NODE_URL : undefined);

/** Prawdziwa warstwa A2 (tylko na telefonie); `undefined` w przeglądarce. */
export const realMesh: Promise<Mesh> | undefined = native ? Mesh.open({ nodeUrl, trustedNodes }) : undefined;

export const mesh: MeshApi = realMesh
  ? lazyMeshApi(realMesh.then((m) => new TsMeshApi(m, { fix: () => fix, battery: () => battery })))
  : fakeMesh;

// Atrapa sama oddaje torbę co 10 s (jak W-17.1). Na telefonie robi to warstwa A2 (co 5 s).
if (nodeUrl && !native) {
  const send = httpTransport(nodeUrl);
  const loop = () => void fakeMesh.syncWith(send);
  loop();
  setInterval(loop, 10_000);
}

if (import.meta.env.DEV) void import('./dev.ts').then((d) => d.installDevTools(fakeMesh));
