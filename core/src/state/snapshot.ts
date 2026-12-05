// Treść migawki (MODEL_DANYCH.md, pkt 5; W-J1.6): punkty, incydenty i (tylko `staff`) SOS
// policzone z dziennika węzła. Podpis i limit 24 KB robi `signSnapshot` (A1); tu tylko treść.
// Węzeł podaje ją jako `snapshotContent` w `IskraNode.create` (server/src/node.ts).
import { encode } from 'cborg';
import type { Event } from '../events.ts';
import { SNAPSHOT_MAX, SNAPSHOT_MAX_ACKED, type SnapshotView } from '../signed-snapshot.ts';
import { incidents, type Incident } from './incidents.ts';
import { points, type PointState } from './points.ts';
import { sosList, type SosState } from './sos.ts';

/**
 * Budżet treści (punkty, incydenty, SOS) w CBOR: 24 KB minus pełne `acked` (500 krótkich id po 9 B)
 * i koperta z podpisem. Wtedy węzeł nie musi skracać `acked`, od którego zależy czyszczenie toreb.
 */
export const SNAPSHOT_CONTENT_BUDGET = SNAPSHOT_MAX - SNAPSHOT_MAX_ACKED * 9 - 512;

export type SnapshotIncident = Omit<Incident, 'closed'>;
/** SOS w migawce `staff`: bez klucza autora (sztab go nie potrzebuje, a migawka mogłaby wyciec). */
export type SnapshotSos = Omit<SosState, 'author'>;

export type SnapshotBody = { points: PointState[]; incidents: SnapshotIncident[]; sos?: SnapshotSos[] };

export type SnapshotContentOptions = {
  trustedNodes: ReadonlySet<string>;
  /** Klucze, od których przyjmujemy `POINT` (klucz „seed”). Bez nich: od każdego. */
  seedAuthors?: ReadonlySet<string>;
  /** Twarde limity (testy); domyślnie tyle, ile mieści się w `budget`. */
  maxIncidents?: number;
  maxSos?: number;
  /** Bajty CBOR na treść; domyślnie SNAPSHOT_CONTENT_BUDGET. */
  budget?: number;
};

/** Największe k ∈ [0, n], dla którego fits(k); fits rośnie monotonicznie w dół (mniej = mniejsze). */
function largestFitting(n: number, fits: (k: number) => boolean): number {
  let lo = 0;
  let hi = n;
  if (fits(n)) return n;
  if (!fits(0)) return -1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Bez pól `undefined` (CBOR i JSON mają je inaczej) i bez prototypów. */
function plain<T>(x: T): T {
  return JSON.parse(JSON.stringify(x)) as T;
}

/**
 * `resident`: punkty i aktywne incydenty, bez SOS i bez kluczy autorów (płynie przez mesh do wszystkich).
 * `staff`: to samo plus pełna lista aktywnych SOS (W-52.1), też bez kluczy autorów.
 * Gdy treść nie mieści się w budżecie: najpierw odpadają incydenty (najmniej pilne: bez rannych, najstarsze),
 * SOS dopiero, gdy nie zostanie żaden incydent. W MVP+: przycięcie do promienia od węzła (MODEL_DANYCH.md, pkt 5).
 */
export function snapshotContent(events: readonly Event[], view: SnapshotView, o: SnapshotContentOptions): SnapshotBody {
  const opts = { trustedNodes: o.trustedNodes };
  const budget = o.budget ?? SNAPSHOT_CONTENT_BUDGET;
  const inc = plain(
    incidents(events, opts)
      .sort((a, b) => Number(b.injured) - Number(a.injured) || b.lastTs - a.lastTs || (a.id < b.id ? -1 : 1))
      .slice(0, o.maxIncidents ?? Infinity)
      .map(({ closed: _c, ...i }) => i),
  );
  const pts = plain(points(events, o.seedAuthors ? { seedAuthors: o.seedAuthors } : {}));
  const sos =
    view === 'staff'
      ? plain(
          sosList(events, opts)
            .sort((a, b) => Number(!!b.injured) - Number(!!a.injured) || b.ts - a.ts || (a.id < b.id ? -1 : 1))
            .slice(0, o.maxSos ?? Infinity)
            .map(({ author: _a, ...s }) => s),
        )
      : undefined;

  const build = (ni: number, ns: number): SnapshotBody => ({
    points: pts,
    incidents: inc.slice(0, ni),
    ...(sos ? { sos: sos.slice(0, ns) } : {}),
  });
  const size = (b: SnapshotBody) => encode({ view, ...b }).length;
  const nSos = sos?.length ?? 0;
  const ni = largestFitting(inc.length, (k) => size(build(k, nSos)) <= budget);
  if (ni >= 0) return build(ni, nSos);
  const ns = largestFitting(nSos, (k) => size(build(0, k)) <= budget);
  return build(0, Math.max(0, ns)); // same punkty za duże: podpis odrzuci (SnapshotTooLarge)
}
