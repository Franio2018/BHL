// Narzędzia deweloperskie na atrapie (tylko `npm run dev`): symulują zgłoszenia z innych telefonów,
// póki nie ma radia od A2. W konsoli: iskraDev.neighborReport('accident', 50, 1)
import { createEvent, generateKeyPair, hazardData, toPos, type HazardCategory } from '@iskra/core';
import type { FakeMesh } from './fake-mesh.ts';
import { forgeries } from './forge.ts';
import type { PermissionKind } from './mesh.ts';

const BASE = { lat: 52.2185, lon: 20.99 };

export function installDevTools(m: FakeMesh): void {
  const near = async (metersNorth: number) => {
    const f = await m.lastFix();
    const base = f ?? { ...BASE, accuracy: 10, ts: Date.now() };
    return toPos(base.lat + metersNorth / 111_320, base.lon, 10, Date.now());
  };
  const api = {
    mesh: m,
    /** Zgłoszenie z innego telefonu (nowy klucz), które przyszło przez mesh z `hops` przeskokami. */
    async neighborReport(category: HazardCategory = 'accident', metersNorth = 50, hops = 1) {
      const k = generateKeyPair();
      const e = createEvent({ secretKey: k.secretKey, publicKey: k.publicKey, type: 'HAZARD', ts: Date.now(), data: hazardData({ category, pos: await near(metersNorth) }) });
      return m.receive(e.raw, 'mesh', hops);
    },
    setPeers: (n: number) => m.setPeers(n),
    /** Moje ostatnie zgłoszenie przekazane `n` różnym telefonom (W-06.7). */
    async relayLast(n = 2) {
      const mine = (await m.bag()).filter((b) => b.own && (b.event.type === 'SOS' || b.event.type === 'HAZARD')).sort((a, b) => b.event.ts - a.event.ts)[0];
      if (mine) for (let i = 0; i < n; i++) m.relayTo(mine.event.id, `peer-${i}`);
      return mine?.event.id;
    },
    /** T-FORGE (W-25.2): zmieniony bajt, fałszywy NODE_ACK i ASSIGN; „Odrzucone” rośnie o 3. */
    async forge() {
      const out: string[] = [];
      for (const raw of forgeries(Date.now())) out.push(await m.receive(raw, 'mesh', 1));
      return out;
    },
    /** Kreator zgód od nowa (W-01.4); przeładowuje stronę. */
    resetConsent() {
      localStorage.removeItem('iskra.fake.permissions');
      localStorage.removeItem('iskra.ui.onboarded');
      location.reload();
    },
    /** Te zgody „użytkownik odrzuci” (do przeładowania strony). */
    denyPermissions: (...kinds: PermissionKind[]) => (m.denyKinds = new Set(kinds)),
    /** Udawany fix GPS (domyślnie Ochota, Warszawa). */
    setFix: (lat = BASE.lat, lon = BASE.lon, accuracy = 10) => (m.devFix = { lat, lon, accuracy, ts: Date.now() }),
  };
  (globalThis as Record<string, unknown>).iskraDev = api;
}
