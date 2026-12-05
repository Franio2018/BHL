// Obraz sytuacji na telefonie z torby (DEMO). W MVP: merge(migawki, torba) (W-12.3).
// Czyste funkcje (testowane w app/test); hooki z API są w hooks.ts.
import { incidents, type EventMeta, type Incident } from '@iskra/core';
import type { BagItem } from './api/mesh.ts';
import { plural } from './labels.ts';

export type PhoneIncident = Incident & {
  /** Są w nim zgłoszenia z innych telefonów (nie tylko moje). */
  fromMesh: boolean;
  /** Najmniejsza liczba przeskoków spośród cudzych zgłoszeń. */
  foreignHops?: number;
  mine: boolean;
};

export function phoneIncidents(bag: readonly BagItem[], trustedNodes: ReadonlySet<string>): PhoneIncident[] {
  const meta = new Map<string, EventMeta>();
  for (const b of bag) meta.set(b.event.id, { hops: b.hops, via: b.via });
  const own = new Set(bag.filter((b) => b.own).map((b) => b.event.id.slice(0, 16)));
  const foreignHops = new Map(bag.filter((b) => !b.own).map((b) => [b.event.id.slice(0, 16), b.hops]));
  return incidents(
    bag.map((b) => b.event),
    { trustedNodes, meta },
  ).map((i) => {
    const hops = i.reportIds.map((id) => foreignHops.get(id)).filter((h): h is number => h !== undefined);
    return {
      ...i,
      fromMesh: hops.length > 0,
      ...(hops.length ? { foreignHops: Math.min(...hops) } : {}),
      mine: i.reportIds.some((id) => own.has(id)),
    };
  });
}

/**
 * Potwierdzenie drugim zgłoszeniem (W-07.1): moje zgłoszenie trafiło do incydentu, który ktoś
 * już zgłosił. Zwraca liczbę osób (niezależnych autorów) albo nic.
 */
export function confirmsExisting(list: readonly PhoneIncident[], myReportId: string): number | undefined {
  const i = list.find((x) => x.reportIds.includes(myReportId.slice(0, 16)));
  return i && i.authors >= 2 ? i.authors : undefined;
}

/** „📡 z sieci telefonów, 1 przeskok” (W-12.2). */
export function meshBadge(hops: number): string {
  return `📡 z sieci telefonów, ${hops} ${plural(hops, 'przeskok', 'przeskoki', 'przeskoków')}`;
}

/** „2 osoby”, „5 osób”. */
export function persons(n: number): string {
  return `${n} ${plural(n, 'osoba', 'osoby', 'osób')}`;
}
