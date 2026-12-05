// Punkty i zapasy (LOGIKA.md, pkt 5). Stan początkowy z `POINT` (dane startowe), potem suma
// `STOCK_DELTA` (PN-Counter: 100 − 10 − 5 = 85 niezależnie od kolejności) i status z `POINT_STATUS`
// (LWW: najnowszy `ts`, remis rozstrzyga większy `author`).
import type { Event, PointKind, PointStatus, Pos } from '../events.ts';
import { posOf, refHex, sorted } from './common.ts';
import { forecast, type Forecast } from './forecast.ts';

/** Dane starsze niż 6 h: „dane mogą być nieaktualne” (W-51.1). */
export const POINT_STALE_MS = 6 * 3_600_000;

export type Stock = { water: number; food: number; fuel: number; meds: number };

export type PointState = {
  id: string;
  name: string;
  kind: PointKind;
  pos: Pos;
  status: PointStatus;
  people: number;
  capacity: number;
  generator: boolean;
  stock: Stock;
  updatedAt: number; // najnowszy ts zmiany punktu (albo POINT)
  /** Brak, gdy punkt nic nie zużywa (0 osób, bez agregatu); MODEL_DANYCH.md ma to pole zawsze. */
  forecast?: Forecast;
};

const STOCK_KEYS = ['water', 'food', 'fuel', 'meds'] as const;

/**
 * `seedAuthors`: jeśli podane, `POINT` przyjmujemy tylko od tych kluczy (klucz „seed”).
 * Zapasy i status może zmienić każdy (MODEL_DANYCH.md, pkt 8: uprawnienia ról później).
 */
export function points(events: Iterable<Event>, o: { seedAuthors?: ReadonlySet<string> } = {}): PointState[] {
  const all = sorted(events);
  const map = new Map<string, PointState>();
  const statusTs = new Map<string, { ts: number; author: string }>();

  for (const e of all) {
    if (e.type !== 'POINT' || (o.seedAuthors && !o.seedAuthors.has(e.author))) continue;
    const d = e.data;
    const pos = posOf(e);
    if (!pos) continue;
    const s = (d.stock ?? {}) as Record<string, unknown>;
    map.set(e.id, {
      id: e.id,
      name: String(d.name),
      kind: d.kind as PointKind,
      pos,
      status: 'open',
      people: Number(d.people ?? 0),
      capacity: Number(d.capacity ?? 0),
      generator: d.generator === true,
      stock: { water: Number(s.water ?? 0), food: Number(s.food ?? 0), fuel: Number(s.fuel ?? 0), meds: Number(s.meds ?? 0) },
      updatedAt: e.ts,
    });
  }

  for (const e of all) {
    const ref = refHex(e);
    const p = ref ? map.get(ref) : undefined;
    if (!p) continue;
    if (e.type === 'STOCK_DELTA' && typeof e.data.delta === 'number') {
      const r = e.data.resource;
      if (r === 'people') p.people += e.data.delta;
      else if ((STOCK_KEYS as readonly unknown[]).includes(r)) p.stock[r as keyof Stock] += e.data.delta;
      else continue;
      p.updatedAt = Math.max(p.updatedAt, e.ts);
    } else if (e.type === 'POINT_STATUS' && typeof e.data.status === 'string') {
      const prev = statusTs.get(p.id);
      if (!prev || e.ts > prev.ts || (e.ts === prev.ts && e.author > prev.author)) {
        statusTs.set(p.id, { ts: e.ts, author: e.author });
        p.status = e.data.status as PointStatus;
      }
      p.updatedAt = Math.max(p.updatedAt, e.ts);
    }
  }
  // stan nie spada poniżej zera na ekranie (dwie osoby wydały tę samą wodę offline)
  for (const p of map.values()) {
    for (const k of STOCK_KEYS) p.stock[k] = Math.max(0, p.stock[k]);
    p.people = Math.max(0, p.people);
    const f = forecast(p);
    if (f) p.forecast = f;
  }
  return [...map.values()];
}

export function isPointStale(p: Pick<PointState, 'updatedAt'>, now: number): boolean {
  return now - p.updatedAt > POINT_STALE_MS;
}
