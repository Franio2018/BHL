// Typy zdarzeń, kody na łączu i walidacja `d` (MODEL_DANYCH.md, pkt 2–3).

export const FORMAT_VERSION = 1;

/** Kody typów (pole `t`). Kodów nie zmieniamy i nie używamy ponownie. */
export const EVENT_CODES = {
  POINT: 1,
  SOS: 2,
  HAZARD: 3,
  SURVEY: 4,
  LOCATION_UPDATE: 5,
  CLOSE: 6,
  NODE_ACK: 7,
  STOCK_DELTA: 8,
  POINT_STATUS: 9,
  TEAM: 10,
  ASSIGN: 11,
  CONFIRM: 12,
  DENY: 13,
  HEARTBEAT: 14,
  TASK_STATUS: 15,
  NODE_CERT: 16,
  PROXIMITY_FIX: 17,
} as const;

export type KnownEventType = keyof typeof EVENT_CODES;
/** Nieznany typ ma nazwę `UNKNOWN_<kod>`: telefon go niesie, UI nie pokazuje. */
export type EventType = KnownEventType | `UNKNOWN_${number}`;

const NAMES: Record<number, KnownEventType> = Object.fromEntries(
  Object.entries(EVENT_CODES).map(([k, v]) => [v, k as KnownEventType]),
);

export function typeName(code: number): EventType {
  return NAMES[code] ?? `UNKNOWN_${code}`;
}

export function typeCode(type: EventType): number {
  if (type in EVENT_CODES) return EVENT_CODES[type as KnownEventType];
  const m = /^UNKNOWN_(\d+)$/.exec(type);
  if (m) return Number(m[1]);
  throw new Error(`nieznany typ: ${type}`);
}

export function isKnownType(type: EventType): type is KnownEventType {
  return type in EVENT_CODES;
}

/** Widok zdekodowanego zdarzenia. Dalej wysyłamy tylko `raw`. */
export type Event = {
  id: string; // hex 64
  v: 1;
  t: number; // kod typu z łącza
  type: EventType;
  author: string; // hex 64
  ts: number;
  data: Record<string, unknown>;
  sig: string; // hex 128
  raw: Uint8Array; // Wire, dokładnie jak przyszło
};

// ── typy pomocnicze ─────────────────────────────────────────────────────────

export type Pos = { lat: number; lon: number; acc: number; fixTs: number };

export const HAZARD_CATEGORIES = ['fire', 'flood', 'collapse', 'gas', 'roadblock', 'accident'] as const;
export type HazardCategory = (typeof HAZARD_CATEGORIES)[number];
export const POINT_KINDS = ['water', 'power', 'shelter', 'pharmacy'] as const;
export type PointKind = (typeof POINT_KINDS)[number];
export const RESOURCES = ['water', 'food', 'fuel', 'meds', 'people'] as const;
export type Resource = (typeof RESOURCES)[number];
export const POINT_STATUSES = ['open', 'full', 'closed'] as const;
export type PointStatus = (typeof POINT_STATUSES)[number];
export const CHANNELS = ['mesh', 'node', 'lora', 'sms', 'beacon'] as const;
export type Channel = (typeof CHANNELS)[number];
export const CLOSE_REASONS = ['safe', 'mistake', 'resolved'] as const;
export type CloseReason = (typeof CLOSE_REASONS)[number];

/** Zdarzenia zaufanych węzłów: przyjmowane tylko od kluczy z listy (MODEL_DANYCH.md, pkt 4). */
export const TRUSTED_ONLY_TYPES: ReadonlySet<EventType> = new Set(['NODE_ACK', 'ASSIGN']);
/** Dane startowe: podpisane kluczem „seed”, nie trafiają do torby telefonu. */
export const SEED_ONLY_TYPES: ReadonlySet<EventType> = new Set(['POINT', 'TEAM']);

/** Maks. liczba krótkich id w jednym `NODE_ACK` (przez LoRa: 8). */
export const NODE_ACK_MAX_IDS = 16;
export const NODE_ACK_MAX_IDS_LORA = 8;
/** Maks. liczba krótkich id w `ASSIGN.also`. */
export const ASSIGN_MAX_ALSO = 2;

const HOUR = 3_600_000;
/** TTL w torbie telefonu; null = do potwierdzenia, undefined = nie trafia do torby. */
export function bagTtl(type: EventType): number | null | undefined {
  switch (type) {
    case 'SOS':
    case 'SURVEY':
      return null;
    case 'NODE_ACK':
      return 48 * HOUR;
    case 'POINT':
    case 'TEAM':
      return undefined;
    default:
      return 24 * HOUR;
  }
}

// ── walidacja ───────────────────────────────────────────────────────────────

/** W treści tylko liczby całkowite (W-K4). Zwraca ścieżkę do pierwszej liczby niecałkowitej. */
export function findNonInteger(x: unknown, path = 'd'): string | null {
  if (typeof x === 'number') return Number.isSafeInteger(x) ? null : path;
  if (typeof x === 'bigint') return null;
  if (x instanceof Uint8Array || x === null || typeof x !== 'object') return null;
  if (Array.isArray(x)) {
    for (let i = 0; i < x.length; i++) {
      const p = findNonInteger(x[i], `${path}[${i}]`);
      if (p) return p;
    }
    return null;
  }
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
    const p = findNonInteger(v, `${path}.${k}`);
    if (p) return p;
  }
  return null;
}

type Check = (v: unknown) => boolean;
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Uint8Array);
const int = (min: number, max = Number.MAX_SAFE_INTEGER): Check => (v) =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
const bytes = (n: number): Check => (v) => v instanceof Uint8Array && v.length === n;
const bool: Check = (v) => typeof v === 'boolean';
const oneOf = (xs: readonly string[]): Check => (v) => typeof v === 'string' && xs.includes(v);
const str = (max: number): Check => (v) => typeof v === 'string' && v.length > 0 && v.length <= max;
const arr = (item: Check, max: number): Check => (v) => Array.isArray(v) && v.length <= max && v.every(item);
const isPos: Check = (v) =>
  isObj(v) &&
  int(-90_000_000, 90_000_000)(v.lat) &&
  int(-180_000_000, 180_000_000)(v.lon) &&
  int(0)(v.acc) &&
  int(0)(v.fixTs) &&
  Object.keys(v).every((k) => ['lat', 'lon', 'acc', 'fixTs'].includes(k));

type Schema = Record<string, { check: Check; required?: boolean }>;
const req = (check: Check) => ({ check, required: true });
const opt = (check: Check) => ({ check });

const stock: Check = (v) =>
  isObj(v) && ['water', 'food', 'fuel', 'meds'].every((k) => int(0)(v[k])) && Object.keys(v).length === 4;

const SCHEMAS: Partial<Record<KnownEventType, Schema>> = {
  SOS: { pos: opt(isPos), noLocation: opt(bool), battery: opt(int(0, 100)), ch: opt(oneOf(CHANNELS)) },
  HAZARD: {
    category: req(oneOf(HAZARD_CATEGORIES)),
    pos: opt(isPos),
    noLocation: opt(bool),
    battery: opt(int(0, 100)),
  },
  SURVEY: { ref: req(bytes(32)), injured: opt(bool), people: opt(int(0, 10_000)), what: opt(str(24)) },
  LOCATION_UPDATE: { ref: req(bytes(32)), pos: req(isPos) },
  CLOSE: { ref: req(bytes(32)), reason: req(oneOf(CLOSE_REASONS)) },
  NODE_ACK: { ids: req((v) => Array.isArray(v) && v.length >= 1 && arr(bytes(8), NODE_ACK_MAX_IDS)(v)) },
  POINT: {
    name: req(str(64)),
    kind: req(oneOf(POINT_KINDS)),
    pos: req(isPos),
    capacity: req(int(0)),
    generator: req(bool),
    stock: req(stock),
    people: req(int(0)),
  },
  STOCK_DELTA: {
    ref: req(bytes(32)),
    resource: req(oneOf(RESOURCES)),
    delta: req(int(Number.MIN_SAFE_INTEGER)),
  },
  POINT_STATUS: { ref: req(bytes(32)), status: req(oneOf(POINT_STATUSES)) },
  TEAM: { name: req(str(64)) },
  ASSIGN: { ref: req(bytes(32)), team: req(bytes(8)), also: opt(arr(bytes(8), ASSIGN_MAX_ALSO)) },
  CONFIRM: { ref: req(bytes(32)) },
  DENY: { ref: req(bytes(32)) },
};

/**
 * Pełna walidacja `d` według schematu typu. Węzeł odrzuca zdarzenia, które nie przechodzą
 * (MODEL_DANYCH.md, Ingest pkt 7); telefon tylko przy tworzeniu własnych.
 * Zwraca null albo opis błędu.
 */
export function validateData(type: EventType, data: unknown): string | null {
  if (!isObj(data)) return 'd nie jest mapą';
  const nonInt = findNonInteger(data);
  if (nonInt) return `liczba niecałkowita w ${nonInt}`;
  if (!isKnownType(type)) return null; // nieznany typ: tylko reguła liczb całkowitych
  const schema = SCHEMAS[type];
  if (!schema) return null; // typy z etapów 4–6 bez schematu w DEMO
  for (const [k, rule] of Object.entries(schema)) {
    if (data[k] === undefined) {
      if (rule.required) return `brak pola d.${k}`;
    } else if (!rule.check(data[k])) {
      return `złe pole d.${k}`;
    }
  }
  for (const k of Object.keys(data)) if (!(k in schema)) return `nieznane pole d.${k}`;
  if ((type === 'SOS' || type === 'HAZARD') && data.pos !== undefined && data.noLocation === true)
    return 'pos i noLocation naraz';
  return null;
}

// ── budowanie danych ────────────────────────────────────────────────────────

/** Stopnie → mikrostopnie, dokładność w górę do pełnych metrów. */
export function toPos(lat: number, lon: number, accuracyM: number, fixTs: number): Pos {
  return {
    lat: Math.round(lat * 1e6),
    lon: Math.round(lon * 1e6),
    acc: Math.ceil(accuracyM),
    fixTs: Math.round(fixTs),
  };
}

/** `d` dla SOS. Bez fixu GPS: `noLocation: true` (W-05.4). */
export function sosData(o: { pos?: Pos; battery?: number; ch?: Channel } = {}): Record<string, unknown> {
  const d: Record<string, unknown> = {};
  if (o.pos) d.pos = o.pos;
  else d.noLocation = true;
  if (o.battery !== undefined) d.battery = Math.round(o.battery);
  if (o.ch) d.ch = o.ch;
  return d;
}

/** `d` dla HAZARD. Bez pozycji: `noLocation: true`. */
export function hazardData(o: { category: HazardCategory; pos?: Pos; battery?: number }): Record<string, unknown> {
  const d: Record<string, unknown> = { category: o.category };
  if (o.pos) d.pos = o.pos;
  else d.noLocation = true;
  if (o.battery !== undefined) d.battery = Math.round(o.battery);
  return d;
}
