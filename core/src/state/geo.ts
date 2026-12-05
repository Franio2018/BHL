// Pozycja i promień niepewności (LOGIKA.md, pkt 2). Pozycje w mikrostopniach.
import type { Pos } from '../events.ts';

/** Prędkość, z jaką rośnie niepewność starej pozycji (człowiek idzie). */
export const DRIFT_M_PER_S = 1.4;
/** Pozycja starsza niż 15 min: „ostatnio widziany”. */
export const STALE_POS_MS = 15 * 60_000;

const R = 6_371_000;
const rad = (micro: number) => (micro / 1e6) * (Math.PI / 180);

/** Odległość w metrach (haversine). */
export function distanceM(a: Pick<Pos, 'lat' | 'lon'>, b: Pick<Pos, 'lat' | 'lon'>): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Promień zgłoszenia `rZ`: na chwilę `ts`, w której autor zgłaszał. Do łączenia i wiarygodności. */
export function reportRadius(pos: Pos, ts: number): number {
  return pos.acc + (Math.max(0, ts - pos.fixTs) / 1000) * DRIFT_M_PER_S;
}

/** Promień na mapie: od „teraz”. Tylko do rysowania. */
export function radius(pos: Pos, now: number): number {
  return reportRadius(pos, now);
}

/** „ostatnio widziany”: fix starszy niż 15 min. */
export function isStalePos(pos: Pos, now: number): boolean {
  return now - pos.fixTs > STALE_POS_MS;
}

export function isPos(v: unknown): v is Pos {
  if (typeof v !== 'object' || v === null) return false;
  const p = v as Record<string, unknown>;
  return ['lat', 'lon', 'acc', 'fixTs'].every((k) => typeof p[k] === 'number');
}

/**
 * Najlepsza znana pozycja spośród kandydatów: najmniejszy promień liczony na wspólną chwilę
 * (najnowszy fix), więc wynik nie zależy od zegara ani kolejności.
 */
export function bestPos(candidates: Pos[]): Pos | undefined {
  if (!candidates.length) return undefined;
  const t = Math.max(...candidates.map((p) => p.fixTs));
  return [...candidates].sort(
    (a, b) => reportRadius(a, t) - reportRadius(b, t) || b.fixTs - a.fixTs || a.lat - b.lat || a.lon - b.lon,
  )[0];
}

/** Stopnie do wyświetlenia (5 miejsc po przecinku, ~1 m). */
export function posToDegrees(p: Pick<Pos, 'lat' | 'lon'>): { lat: number; lon: number } {
  return { lat: p.lat / 1e6, lon: p.lon / 1e6 };
}
