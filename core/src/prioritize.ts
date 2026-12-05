// Kolejność wysyłki (LOGIKA.md, pkt 1; W-21.1). Kotlin ma kopię, sprawdzaną wektorem prioritize.json.
import { toHex } from './bytes.ts';
import type { Event } from './events.ts';

export type PrioClass = 0 | 1 | 2 | 3 | 4;

const refHex = (e: Event): string | undefined =>
  e.data.ref instanceof Uint8Array ? toHex(e.data.ref) : undefined;

/** id zgłoszeń, do których jest `SURVEY` z `injured: true`. */
export function injuredRefs(events: Iterable<Event>): Set<string> {
  const s = new Set<string>();
  for (const e of events) if (e.type === 'SURVEY' && e.data.injured === true) {
    const r = refHex(e);
    if (r) s.add(r);
  }
  return s;
}

/** Klasa bez dziedziczenia po `ref` (LOCATION_UPDATE = 3). */
function baseClass(e: Event, injured: Set<string>): PrioClass {
  switch (e.type) {
    case 'SOS':
    case 'NODE_ACK':
    case 'ASSIGN':
      return 0;
    case 'SURVEY':
      return e.data.injured === true ? 0 : 2;
    case 'HAZARD':
      return injured.has(e.id) ? 1 : 3;
    case 'CLOSE':
      return 1;
    case 'STOCK_DELTA':
    case 'POINT_STATUS':
      return 2;
    case 'LOCATION_UPDATE':
      return 3;
    default:
      return 4;
  }
}

/**
 * Klasy priorytetu dla zbioru zdarzeń: 0 = najpilniejsze.
 * `LOCATION_UPDATE` dziedziczy klasę po `ref`, jeśli jest wyższa (mniejsza liczba).
 * `context` to dodatkowe zdarzenia (np. cała torba), z których bierzemy SURVEY i ref.
 */
export function prioClasses(events: Event[], context: Event[] = []): Map<string, PrioClass> {
  const all = [...events, ...context];
  const injured = injuredRefs(all);
  const byId = new Map(all.map((e) => [e.id, e]));
  const out = new Map<string, PrioClass>();
  for (const e of events) {
    let c = baseClass(e, injured);
    if (e.type === 'LOCATION_UPDATE') {
      const r = refHex(e);
      const ref = r ? byId.get(r) : undefined;
      if (ref && ref.type !== 'LOCATION_UPDATE') c = Math.min(c, baseClass(ref, injured)) as PrioClass;
    }
    out.set(e.id, c);
  }
  return out;
}

export function prioClass(e: Event, context: Event[] = []): PrioClass {
  return prioClasses([e], context).get(e.id)!;
}

/** Kolejność wysyłki: klasa 0 → 4, w klasie starsze najpierw (`ts`, potem `id`). */
export function prioritize(events: Event[], context: Event[] = []): Event[] {
  const cls = prioClasses(events, context);
  return [...events].sort(
    (a, b) => cls.get(a.id)! - cls.get(b.id)! || a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/** Na wąskich łączach (LoRa, SMS, latarnia) wychodzi tylko klasa 0–1. */
export function narrowLinkOnly(events: Event[], context: Event[] = []): Event[] {
  const cls = prioClasses(events, context);
  return prioritize(events.filter((e) => cls.get(e.id)! <= 1), context);
}
