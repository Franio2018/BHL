// Czyste funkcje mapy i listy punktów na telefonie (W-12.4, W-12.5, W-51.1; INTERFEJS.md, pkt 5).
import { isPointStale, isStalePos, POINT_KINDS, radius, type PointKind, type PointState, type Pos } from '@iskra/core';
import { ago } from './labels.ts';

/** Ukryte typy punktów z preferencji (JSON); śmieci i nieznane typy pomijamy. */
export function parseHidden(raw: string | null): Set<PointKind> {
  try {
    const v: unknown = JSON.parse(raw ?? '[]');
    return new Set(Array.isArray(v) ? v.filter((k): k is PointKind => (POINT_KINDS as readonly unknown[]).includes(k)) : []);
  } catch {
    return new Set();
  }
}

export function visiblePoints(pts: readonly PointState[], hidden: ReadonlySet<PointKind>): PointState[] {
  return pts.filter((p) => !hidden.has(p.kind));
}

/** „sprzed 7 h” (bez „temu”); świeże: „sprzed chwili”. */
export function sinceText(ms: number): string {
  const a = ago(ms);
  return a === 'przed chwilą' ? 'sprzed chwili' : `sprzed ${a.replace(/ temu$/, '')}`;
}

/** Wiek danych punktu (W-51.1): po 6 h ostrzeżenie „dane mogą być nieaktualne”. */
export function pointAge(p: Pick<PointState, 'updatedAt'>, now: number): { text: string; stale: boolean } {
  const stale = isPointStale(p, now);
  const since = sinceText(Math.max(0, now - p.updatedAt));
  return { text: stale ? `dane ${since}, mogą być nieaktualne` : `dane ${since}`, stale };
}

const FORECAST_RES = { water: 'woda', food: 'żywność', fuel: 'paliwo' } as const;

/** „⏳ 10 h · kończy się paliwo” (W-12.4, kolor z `forecast()`); bez zużycia nic. */
export function forecastText(p: Pick<PointState, 'forecast'>): string | undefined {
  const f = p.forecast;
  if (!f) return undefined;
  const t = f.hours >= 48 ? `${Math.floor(f.hours / 24)} d ${f.hours % 24} h` : `${f.hours} h`; // jak w dashboard/src/model.ts
  return `⏳ ${t} · kończy się ${FORECAST_RES[f.resource]}`;
}

/**
 * Niepewna pozycja (W-12.5): promień okręgu w m = `radius(pos, teraz)` (rośnie 1,4 m/s od fixu);
 * po 15 min etykieta „ostatnio widziany …”.
 */
export function uncertainty(pos: Pos, now: number): { meters: number; lastSeen?: string } {
  return { meters: radius(pos, now), ...(isStalePos(pos, now) ? { lastSeen: `ostatnio widziany ${ago(now - pos.fixTs)}` } : {}) };
}
