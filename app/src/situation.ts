// Obraz sytuacji na telefonie: merge(migawki, torba) (W-12.3, LOGIKA.md, pkt 7).
// Czyste funkcje (testowane w app/test); hooki z API są w hooks.ts.
import {
  assignedFor, assignments, decodeSnapshot, incidentOf, merge, toHex,
  type Event, type EventMeta, type Incident, type PointState, type SignedSnapshot, type Situation,
} from '@iskra/core';
import type { BagItem, MeshStatus } from './api/mesh.ts';
import { ago, hhmm, plural } from './labels.ts';

export type PhoneIncident = Incident & {
  /** Są w nim zgłoszenia z innych telefonów (nie tylko moje). */
  fromMesh: boolean;
  /** Najmniejsza liczba przeskoków spośród cudzych zgłoszeń. */
  foreignHops?: number;
  mine: boolean;
  /** Wysłałem już „Już nieaktualne” do któregoś zgłoszenia incydentu. */
  deniedByMe: boolean;
};

/** Migawki z wtyczki (już zweryfikowane przy przyjęciu); nieczytelne pomijamy. */
export function decodeSnapshots(raws: readonly Uint8Array[]): SignedSnapshot[] {
  const out: SignedSnapshot[] = [];
  for (const raw of raws) {
    try {
      out.push(decodeSnapshot(raw));
    } catch {
      /* uszkodzona migawka: mapa liczy się z torby */
    }
  }
  return out;
}

/** Obraz sytuacji: `merge(migawki, torba)` (W-12.3, LOGIKA.md, pkt 7). Bez migawek = sama torba. */
export function phoneSituation(
  bag: readonly BagItem[],
  trustedNodes: ReadonlySet<string>,
  seed: readonly Event[] = [],
  snapshots: readonly Uint8Array[] = [],
  seedAuthors?: ReadonlySet<string>,
): Situation {
  const meta = new Map<string, EventMeta>();
  for (const b of bag) meta.set(b.event.id, { hops: b.hops, via: b.via });
  return merge(decodeSnapshots(snapshots), [...seed, ...bag.map((b) => b.event)], {
    trustedNodes, meta, ...(seedAuthors ? { seedAuthors } : {}),
  });
}

/**
 * `seed`: zdarzenia startowe (`POINT`, `TEAM`) z buildu aplikacji. Nie trafiają do torby (W-31.1),
 * a są potrzebne do nazw ekip i punktów. `snapshots`: migawki węzłów z wtyczki.
 */
export function phoneIncidents(
  bag: readonly BagItem[],
  trustedNodes: ReadonlySet<string>,
  seed: readonly Event[] = [],
  snapshots: readonly Uint8Array[] = [],
): PhoneIncident[] {
  const own = new Set(bag.filter((b) => b.own).map((b) => b.event.id.slice(0, 16)));
  const foreignHops = new Map(bag.filter((b) => !b.own).map((b) => [b.event.id.slice(0, 16), b.hops]));
  const myDenies = new Set(
    bag.filter((b) => b.own && b.event.type === 'DENY' && b.event.data.ref instanceof Uint8Array)
      .map((b) => toHex(b.event.data.ref as Uint8Array).slice(0, 16)),
  );
  return phoneSituation(bag, trustedNodes, seed, snapshots).incidents.map((i) => {
    const hops = i.reportIds.map((id) => foreignHops.get(id)).filter((h): h is number => h !== undefined);
    return {
      ...i,
      fromMesh: hops.length > 0,
      ...(hops.length ? { foreignHops: Math.min(...hops) } : {}),
      mine: i.reportIds.some((id) => own.has(id)),
      deniedByMe: i.reportIds.some((id) => myDenies.has(id)),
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

/** Punkty: stan z migawki (albo z danych startowych) + zmiany zapasów i statusu z torby (W-12.1, W-12.3). */
export function phonePoints(
  bag: readonly BagItem[],
  seed: readonly Event[],
  seedAuthors: ReadonlySet<string>,
  snapshots: readonly Uint8Array[] = [],
  trustedNodes: ReadonlySet<string> = new Set(),
): PointState[] {
  return phoneSituation(bag, trustedNodes, seed, snapshots, seedAuthors).points;
}

export type MyReport = {
  item: BagItem;
  kind: 'SOS' | 'HAZARD';
  status: 'held' | 'waiting' | 'delivered' | 'assigned';
  deliveredAt?: number;
  assigned?: { teamName: string; at: number; id: string };
};

/**
 * Status moich zgłoszeń (W-06.6, W-15.1, W-15.2): „czeka” → „✓ dotarło do sztabu” (NODE_ACK)
 * → „🚑 ekipa w drodze” (ASSIGN z moim id w ref/also albo przydział incydentu z moim zgłoszeniem).
 */
export function myReports(
  bag: readonly BagItem[],
  trustedNodes: ReadonlySet<string>,
  now: number,
  seed: readonly Event[] = [],
  list = phoneIncidents(bag, trustedNodes, seed),
  /** Z `phoneSituation`: zgłoszenia objęte migawką dotarły do węzła, choćby NODE_ACK nie doszedł. */
  reached?: { covered: ReadonlySet<string>; snapshotGen?: number },
): MyReport[] {
  const assigns = assignments(
    [...seed, ...bag.map((b) => b.event)],
    trustedNodes,
  );
  const out: MyReport[] = [];
  for (const item of bag) {
    const t = item.event.type;
    if (!item.own || (t !== 'SOS' && t !== 'HAZARD')) continue;
    const a = t === 'HAZARD' ? incidentOf(list, item.event.id)?.assigned : assignedFor([item.event.id], assigns);
    const deliveredAt =
      item.deliveredAt ?? (reached?.snapshotGen !== undefined && reached.covered.has(item.event.id.slice(0, 16)) ? reached.snapshotGen : undefined);
    const status = a ? 'assigned' : deliveredAt ? 'delivered' : item.holdUntil && item.holdUntil > now ? 'held' : 'waiting';
    out.push({
      item,
      kind: t,
      status,
      ...(deliveredAt ? { deliveredAt } : {}),
      ...(a ? { assigned: { teamName: a.teamName, at: a.at, id: a.id } } : {}),
    });
  }
  return out.sort((x, y) => y.item.event.ts - x.item.event.ts);
}

/** Tekst statusu na liście „Moje”. */
export function statusText(r: MyReport): string {
  switch (r.status) {
    case 'held':
      return 'zapisane · można cofnąć';
    case 'waiting':
      return 'czeka na kontakt ze sztabem';
    case 'delivered':
      return `✓ dotarło do sztabu ${hhmm(r.deliveredAt!)}`;
    case 'assigned':
      return `🚑 ekipa w drodze: ${r.assigned!.teamName} (${hhmm(r.assigned!.at)})`;
  }
}

/**
 * Pasek sieci (W-25.1, INTERFEJS.md, pkt 6), jedna linia:
 * „🌐 połączono ze sztabem · wszystko dostarczone”,
 * „📡 3 telefony obok · niosę 5 (1 SOS) · sztab: 14 min temu”,
 * „📡 nikogo w pobliżu · niosę 5 · sztab: 2 h temu”, „🔋 tryb oszczędny · szukam rzadziej”.
 */
export function networkBar(s: Pick<MeshStatus, 'mode' | 'peersNearby' | 'carrying' | 'carryingSos' | 'node'>, now: number): string {
  if (s.mode === 'saver') return '🔋 tryb oszczędny · szukam rzadziej';
  if (s.node.reachable) return `🌐 połączono ze sztabem · ${s.carrying ? `wysyłam ${s.carrying}` : 'wszystko dostarczone'}`;
  const peers = s.peersNearby ? `${s.peersNearby} ${plural(s.peersNearby, 'telefon', 'telefony', 'telefonów')} obok` : 'nikogo w pobliżu';
  const carry = `niosę ${s.carrying}${s.carryingSos ? ` (${s.carryingSos} SOS)` : ''}`;
  const hq = s.node.lastAckAt !== undefined ? `sztab: ${ago(now - s.node.lastAckAt)}` : 'sztab: jeszcze bez kontaktu';
  return `📡 ${peers} · ${carry} · ${hq}`;
}

/** „📡 z sieci telefonów, 1 przeskok” (W-12.2). */
export function meshBadge(hops: number): string {
  return `📡 z sieci telefonów, ${hops} ${plural(hops, 'przeskok', 'przeskoki', 'przeskoków')}`;
}

/** „2 osoby”, „5 osób”. */
export function persons(n: number): string {
  return `${n} ${plural(n, 'osoba', 'osoby', 'osób')}`;
}
