// Treść migawki (MODEL_DANYCH.md, pkt 5; W-J1.6): punkty, incydenty i (tylko `staff`) SOS
// policzone z dziennika węzła. Podpis i limit 24 KB robi `signSnapshot` (A1); tu tylko treść.
// Węzeł podaje ją jako `snapshotContent` w `IskraNode.create` (server/src/node.ts).
import type { Event } from '../events.ts';
import type { SnapshotView } from '../signed-snapshot.ts';
import { incidents, type Incident } from './incidents.ts';
import { points, type PointState } from './points.ts';
import { sosList, type SosState } from './sos.ts';

/**
 * Ile pozycji mieści się w 24 KB razem z pełnym `acked` (500 krótkich id, ~4,5 KB), żeby węzeł
 * nie musiał skracać `acked` (test rozmiaru w core/test/snapshot.test.ts). W MVP: przycięcie do promienia.
 */
export const SNAPSHOT_MAX_INCIDENTS = 30;
export const SNAPSHOT_MAX_SOS = 20;

export type SnapshotIncident = Omit<Incident, 'closed'>;
/** SOS w migawce `staff`: bez klucza autora (sztab go nie potrzebuje, a migawka mogłaby wyciec). */
export type SnapshotSos = Omit<SosState, 'author'>;

export type SnapshotBody = { points: PointState[]; incidents: SnapshotIncident[]; sos?: SnapshotSos[] };

export type SnapshotContentOptions = {
  trustedNodes: ReadonlySet<string>;
  /** Klucze, od których przyjmujemy `POINT` (klucz „seed”). Bez nich: od każdego. */
  seedAuthors?: ReadonlySet<string>;
  maxIncidents?: number;
  maxSos?: number;
};

/** Bez pól `undefined` (CBOR i JSON mają je inaczej) i bez prototypów. */
function plain<T>(x: T): T {
  return JSON.parse(JSON.stringify(x)) as T;
}

/**
 * `resident`: punkty i aktywne incydenty, bez SOS i bez kluczy autorów (płynie przez mesh do wszystkich).
 * `staff`: to samo plus aktywne SOS. Gdy pozycji jest za dużo: najpierw z rannymi, potem najnowsze.
 */
export function snapshotContent(events: readonly Event[], view: SnapshotView, o: SnapshotContentOptions): SnapshotBody {
  const opts = { trustedNodes: o.trustedNodes };
  const inc = incidents(events, opts)
    .sort((a, b) => Number(b.injured) - Number(a.injured) || b.lastTs - a.lastTs || (a.id < b.id ? -1 : 1))
    .slice(0, o.maxIncidents ?? SNAPSHOT_MAX_INCIDENTS);
  const body: SnapshotBody = {
    points: points(events, o.seedAuthors ? { seedAuthors: o.seedAuthors } : {}),
    incidents: inc.map(({ closed: _c, ...i }) => i),
  };
  if (view === 'staff') {
    body.sos = sosList(events, opts)
      .sort((a, b) => Number(!!b.injured) - Number(!!a.injured) || b.ts - a.ts || (a.id < b.id ? -1 : 1))
      .slice(0, o.maxSos ?? SNAPSHOT_MAX_SOS)
      .map(({ author: _a, ...s }) => s);
  }
  return plain(body);
}
