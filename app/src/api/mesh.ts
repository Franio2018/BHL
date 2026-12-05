// Kontrakt UI ↔ warstwa mesh (A3 ↔ A2). Kształt jak wtyczka `Mesh` z PLAN.md, pkt 6, żeby
// w MVP wymienić tylko implementację (Capacitor → Kotlin), a nie ekrany.
//   DEMO:  implementacja w TS (torba w Dexie + wtyczka `Nearby`, A2 w app/src/mesh/).
//   MVP:   adapter na wtyczkę `Mesh` (Kotlin, MeshService).
//   Do czasu gotowości A2: `FakeMesh` (app/src/api/fake-mesh.ts), torba w pamięci + localStorage.
// UI nie trzyma własnej bazy zdarzeń: wszystko bierze z `bag()` i `snapshots()`.
import type { Event, Via } from '@iskra/core';

export type Role = 'resident' | 'operator' | 'team' | 'staff' | 'sms_gateway';

/** Zdarzenie z torby z polami lokalnymi (poza podpisem). */
export type BagItem = {
  event: Event;
  hops: number;
  via: Via;
  own: boolean;
  /** Mój zapis potwierdzony przez węzeł (`NODE_ACK`). */
  deliveredAt?: number;
  /** Własne: do kiedy działa „Cofnij” (nic nie wychodzi z telefonu). */
  holdUntil?: number;
  /** Ilu różnym telefonom przekazano (W-06.7, od MVP). */
  relayedTo?: number;
};

export type LinkName = 'mesh' | 'node' | 'lora' | 'sms' | 'beacon';
export type LinkState = 'off' | 'idle' | 'working' | 'error';

export type MeshStatus = {
  mode: 'active' | 'standby' | 'saver' | 'beacon';
  peersNearby: number;
  carrying: number;
  carryingSos: number;
  node: { reachable: boolean; lastAckAt?: number };
  links: { name: LinkName; state: LinkState; detail?: string }[];
  counters: { received: number; sent: number; rejected: number };
};

export type PermissionValue = 'granted' | 'denied' | 'prompt';

/**
 * Zgody z PROTOKOL_MESH.md, pkt 10 (W-01.4). `battery`: ISKRA wyłączona z optymalizacji baterii
 * (REQUEST_IGNORE_BATTERY_OPTIMIZATIONS). `sms` opcjonalna. Pola od `notifications` w dół: od MVP.
 */
export type PermissionKind = 'nearby' | 'location' | 'notifications' | 'battery' | 'sms';

export type PermissionsState = {
  /** Bluetooth / urządzenia w pobliżu (Nearby). */
  nearby: PermissionValue;
  location: PermissionValue;
  notifications?: PermissionValue;
  battery?: PermissionValue;
  sms?: PermissionValue;
};

export type Fix = { lat: number; lon: number; accuracy: number; ts: number };

export interface MeshApi {
  /** Uruchamia mesh (zgody muszą być dane). */
  start(): Promise<void>;
  permissions(): Promise<PermissionsState>;
  /**
   * Prosi o podane zgody (systemowe okno; dla `battery` okno wyjątku z optymalizacji). Bez argumentu:
   * `nearby` i `location` (jak w DEMO). Zwraca stan wszystkich zgód po odpowiedzi.
   */
  requestPermissions(o?: { kinds: PermissionKind[] }): Promise<PermissionsState>;
  identity(): Promise<{ publicKey: string }>;
  /** Podpis i zapis w torbie. Promise rozwiązuje się dopiero po zapisie (W-05.3). */
  publish(o: { type: 'SOS' | 'HAZARD' | 'SURVEY' | 'LOCATION_UPDATE' | 'CLOSE' | 'STOCK_DELTA' | 'POINT_STATUS' | 'DENY' | 'CONFIRM'; data: Record<string, unknown> }): Promise<{ id: string }>;
  /** „Cofnij”: tylko póki trwa `holdUntil`. */
  cancel(o: { id: string }): Promise<{ ok: boolean }>;
  bag(): Promise<BagItem[]>;
  /** Podpisane migawki (Wire migawki), najnowsza od każdego zaufanego węzła. */
  snapshots(): Promise<Uint8Array[]>;
  status(): Promise<MeshStatus>;
  setRole(o: { role: Role }): Promise<void>;
  /** Ostatni fix GPS albo nic (SOS nie czeka na GPS, W-05.4). */
  lastFix(): Promise<Fix | undefined>;
  /** Bateria w procentach, jeśli wiadomo. */
  battery(): Promise<number | undefined>;
  /** Powiadomienie o zmianie torby albo stanu. Zwraca funkcję wyrejestrowania. */
  onChange(cb: (what: 'bag' | 'status') => void): () => void;
}

/** Czas na „Cofnij” po zapisie własnego zgłoszenia (W-05.2, W-06.3). */
export const UNDO_MS = 5_000;
