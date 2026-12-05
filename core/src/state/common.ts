// Wspólne dla funkcji stanu: kolejność (ts, id), ref, kto może zamknąć (LOGIKA.md, pkt 3).
import { toHex } from '../bytes.ts';
import type { Event, Pos } from '../events.ts';
import { isPos } from './geo.ts';

/** Pola lokalne zdarzenia (poza podpisem): z jaką liczbą przeskoków i którym kanałem przyszło. */
export type EventMeta = { hops?: number; via?: string };
export type MetaMap = ReadonlyMap<string, EventMeta>;

export type StateOptions = {
  /** Klucze publiczne (hex) zaufanych węzłów. */
  trustedNodes: ReadonlySet<string>;
  meta?: MetaMap;
};

export type Assigned = { team: string; teamName: string; at: number; id: string };

/** Kolejność niezależna od napływu: (ts, id). */
export function byTsId(a: Event, b: Event): number {
  return a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function sorted(events: Iterable<Event>): Event[] {
  const seen = new Map<string, Event>();
  for (const e of events) seen.set(e.id, e); // zbiór po id
  return [...seen.values()].sort(byTsId);
}

export function refHex(e: Event): string | undefined {
  const r = e.data.ref;
  return r instanceof Uint8Array && r.length === 32 ? toHex(r) : undefined;
}

export function posOf(e: Event): Pos | undefined {
  return isPos(e.data.pos) ? (e.data.pos as Pos) : undefined;
}

/**
 * Ważne zamknięcia: `CLOSE` liczy się tylko od autora `ref` (safe, mistake) albo od zaufanego
 * węzła (resolved). Zwraca id zgłoszenia → rodzaj zamknięcia.
 */
export function validCloses(events: Event[], trusted: ReadonlySet<string>): Map<string, { by: 'author' | 'node'; reason: string; at: number }> {
  const byId = new Map(events.map((e) => [e.id, e]));
  const out = new Map<string, { by: 'author' | 'node'; reason: string; at: number }>();
  for (const c of events) {
    if (c.type !== 'CLOSE') continue;
    const ref = refHex(c);
    const target = ref ? byId.get(ref) : undefined;
    if (!ref || !target) continue;
    const reason = String(c.data.reason);
    let by: 'author' | 'node' | undefined;
    if (trusted.has(c.author) && reason === 'resolved') by = 'node';
    else if (c.author === target.author && (reason === 'safe' || reason === 'mistake')) by = 'author';
    if (!by) continue;
    const prev = out.get(ref);
    // zamknięcie przez węzeł ważniejsze; w obrębie rodzaju najwcześniejsze
    if (!prev || (prev.by === 'author' && by === 'node') || (prev.by === by && c.ts < prev.at)) out.set(ref, { by, reason, at: c.ts });
  }
  return out;
}

/** Najlepsza pozycja zgłoszenia: własna `pos` i `LOCATION_UPDATE` od tego samego autora. */
export function locationUpdates(events: Event[]): Map<string, Pos[]> {
  const byId = new Map(events.map((e) => [e.id, e]));
  const out = new Map<string, Pos[]>();
  for (const e of events) {
    if (e.type !== 'LOCATION_UPDATE') continue;
    const ref = refHex(e);
    const target = ref ? byId.get(ref) : undefined;
    const pos = posOf(e);
    if (!ref || !target || !pos || target.author !== e.author) continue;
    out.set(ref, [...(out.get(ref) ?? []), pos]);
  }
  return out;
}
