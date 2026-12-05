// Jedna ścieżka przyjmowania zdarzeń (PROTOKOL_MESH.md, pkt 7). Każde łącze (mesh, węzeł,
// LoRa, SMS, latarnia) i węzeł przyjmują zdarzenia tylko przez `ingest`.
import { toHex } from './bytes.ts';
import { shortIdHex } from './codec.ts';
import { bagTtl, SEED_ONLY_TYPES, TRUSTED_ONLY_TYPES, type Event, type EventType } from './events.ts';
import { prioClass, type PrioClass } from './prioritize.ts';
import { parseWire, verifyEvent, type RejectReason } from './verify.ts';

export type Via = 'self' | 'mesh' | 'node' | 'lora' | 'sms' | 'beacon';

/** Wpis w torbie (telefon) albo w dzienniku (węzeł). Pola lokalne są poza podpisem. */
export type BagEntry = {
  id: string; // hex 64
  id8: string; // hex 16
  raw: Uint8Array; // Wire, dokładnie jak przyszło
  event: Event;
  type: EventType;
  author: string;
  ts: number;
  ref?: string; // hex 64
  prio: PrioClass;
  hops: number; // najmniejsza znana liczba przeskoków
  via: Via;
  receivedAt: number;
  holdUntil?: number; // własne: do kiedy działa „Cofnij”
  expiresAt: number | null; // null = do potwierdzenia
  own: boolean;
  trusted: boolean; // od zaufanego węzła: nie wraca do węzła, nie jest „niepotwierdzone”
  deliveredAt?: number; // własne, potwierdzone przez węzeł
};

type MaybePromise<T> = T | Promise<T>;

/** Magazyn pod Ingestem: torba w Dexie, `MemoryBag`, dziennik SQLite na węźle. */
export interface IngestStore {
  hasTombstone(id8: string): MaybePromise<boolean>;
  get(id: string): MaybePromise<Pick<BagEntry, 'hops' | 'prio' | 'type'> | undefined>;
  updateHops(id: string, hops: number): MaybePromise<void>;
  /** Ile zdarzeń (i ile SOS) autora przyjęto od `since` (po `receivedAt`). */
  countRecent(author: string, since: number): MaybePromise<{ total: number; sos: number }>;
  put(entry: BagEntry): MaybePromise<void>;
  /** Czy jest `SURVEY {injured: true}` z `ref` do tego id (HAZARD przyszedł po ankiecie). */
  hasInjuredSurveyFor?(id: string): MaybePromise<boolean>;
  setPrio?(id: string, prio: PrioClass): MaybePromise<void>;
  /** Telefon: cudze potwierdzone → usuń i nagrobek 48 h; własne → `deliveredAt`. */
  applyNodeAck?(ids8: string[], ack: Event, now: number): MaybePromise<void>;
}

export type IngestLimits = { perHour: number; sosPerHour: number };
export const DEFAULT_LIMITS: IngestLimits = { perHour: 60, sosPerHour: 5 };
export const HOUR_MS = 3_600_000;

export type IngestOptions = {
  /** Klucze publiczne (hex) zaufanych węzłów, z `seed/nodes.json`. */
  trustedNodes: ReadonlySet<string>;
  /** Mój klucz publiczny (hex): własne zdarzenia bez limitów, `own: true`. */
  self?: string;
  /** `node`: pełny schemat `d`, zostawia `POINT`/`TEAM`. `phone`: `POINT`/`TEAM` nie trafiają do torby. */
  mode?: 'phone' | 'node';
  /** `false` wyłącza limity autora. */
  limits?: IngestLimits | false;
};

export type IngestInput = { raw: Uint8Array; via: Via; hops?: number; now: number };

export type IngestResult =
  | { status: 'accepted'; event: Event; entry: BagEntry; trusted: boolean }
  | { status: 'duplicate'; id: string }
  | { status: 'tombstone'; id: string }
  | { status: 'ignored'; reason: 'seed_only'; event: Event }
  | { status: 'rejected'; reason: RejectReason; detail?: string; event?: Event };

export function refOf(e: Event): string | undefined {
  return e.data.ref instanceof Uint8Array && e.data.ref.length === 32 ? toHex(e.data.ref) : undefined;
}

/** Krótkie id (hex 16) potwierdzone przez `NODE_ACK`. */
export function ackedIds(ack: Event): string[] {
  const ids = ack.data.ids;
  if (!Array.isArray(ids)) return [];
  return ids.filter((x): x is Uint8Array => x instanceof Uint8Array && x.length === 8).map((x) => toHex(x));
}

export async function ingest(input: IngestInput, store: IngestStore, opts: IngestOptions): Promise<IngestResult> {
  const { raw, via, now } = input;
  const hops = input.hops ?? 0;
  const mode = opts.mode ?? 'phone';

  // 1. rozmiar, dekodowanie, wymagane pola
  const parsed = parseWire(raw);
  if (!parsed.ok) return { status: 'rejected', reason: parsed.reason, detail: parsed.detail };
  const event = parsed.event;
  const id8 = shortIdHex(event.id);

  // 2. nagrobek: już dostarczone, pomiń po cichu
  if (await store.hasTombstone(id8)) return { status: 'tombstone', id: event.id };

  // 3. już mam: tylko najmniejsza liczba przeskoków
  const existing = await store.get(event.id);
  if (existing) {
    if (hops < existing.hops) await store.updateHops(event.id, hops);
    return { status: 'duplicate', id: event.id };
  }

  // 4. wersja, podpis, czas (+ schemat na węźle)
  const v = verifyEvent(event, now, { strict: mode === 'node' });
  if (!v.ok) return { status: 'rejected', reason: v.reason, detail: v.detail, event };

  // 5. zaufanie przed limitami
  const trusted = opts.trustedNodes.has(event.author);
  if (TRUSTED_ONLY_TYPES.has(event.type) && !trusted)
    return { status: 'rejected', reason: 'untrusted_node', event };

  if (mode === 'phone' && SEED_ONLY_TYPES.has(event.type)) return { status: 'ignored', reason: 'seed_only', event };

  // 6. limity autora (okno 1 h, tylko cudzy, niezaufany autor)
  const own = opts.self !== undefined && event.author === opts.self;
  const limits = opts.limits === undefined ? DEFAULT_LIMITS : opts.limits;
  if (!trusted && !own && limits) {
    const c = await store.countRecent(event.author, now - HOUR_MS);
    if (c.total >= limits.perHour || (event.type === 'SOS' && c.sos >= limits.sosPerHour))
      return { status: 'rejected', reason: 'rate_limit', event };
  }

  // 7. zapis (prio, TTL, via, hops)
  const ref = refOf(event);
  let prio = prioClass(event);
  if (event.type === 'HAZARD' && store.hasInjuredSurveyFor && (await store.hasInjuredSurveyFor(event.id))) prio = 1;
  if (event.type === 'LOCATION_UPDATE' && ref) {
    const r = await store.get(ref);
    if (r && r.prio < prio) prio = r.prio;
  }
  const ttl = bagTtl(event.type);
  const entry: BagEntry = {
    id: event.id,
    id8,
    raw,
    event,
    type: event.type,
    author: event.author,
    ts: event.ts,
    ref,
    prio,
    hops: own ? 0 : hops,
    via: own ? 'self' : via,
    receivedAt: now,
    expiresAt: ttl === null || ttl === undefined ? null : now + ttl,
    own,
    trusted,
  };
  await store.put(entry);

  // 8. SURVEY.injured podnosi priorytet zgłoszenia, którego dotyczy
  if (event.type === 'SURVEY' && event.data.injured === true && ref && store.setPrio) {
    const r = await store.get(ref);
    if (r && r.type === 'HAZARD' && r.prio > 1) await store.setPrio(ref, 1);
  }

  // potwierdzenie od zaufanego węzła czyści torbę
  if (event.type === 'NODE_ACK' && trusted && store.applyNodeAck) await store.applyNodeAck(ackedIds(event), event, now);

  return { status: 'accepted', event, entry, trusted };
}
