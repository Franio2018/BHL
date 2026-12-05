// Deduplikacja i wiarygodność (LOGIKA.md, pkt 3–4). Wynik nie zależy od kolejności napływu
// ani od chwili liczenia: sortujemy po (ts, id), a do łączenia używamy promienia zgłoszenia `rZ`.
import { shortIdHex } from '../codec.ts';
import type { Event, HazardCategory, Pos } from '../events.ts';
import { assignedFor, assignments, type Assignment } from './assignments.ts';
import { locationUpdates, posOf, refHex, sorted, validCloses, type Assigned, type StateOptions } from './common.ts';
import { bestPos, distanceM, reportRadius } from './geo.ts';

/** Maks. odległość od pierwszego zgłoszenia incydentu. */
export const MERGE_RADIUS_M = 200;

const MIN = 60_000;
/** Okno czasu od ostatniego zgłoszenia w incydencie. */
export const CATEGORY_WINDOW_MS: Record<HazardCategory, number> = {
  fire: 30 * MIN,
  gas: 30 * MIN,
  accident: 30 * MIN,
  flood: 6 * 60 * MIN,
  collapse: 6 * 60 * MIN,
  roadblock: 6 * 60 * MIN,
};

export type CredibilityLabel = 'verified' | 'uncertain' | 'false_alarm';

export type Incident = {
  id: string; // id najstarszego zgłoszenia według (ts, id)
  category: HazardCategory;
  pos?: Pos; // brak: „miejsce nieznane”
  uncertain: boolean; // bez pozycji albo rZ > 200 m: nie łączymy
  reports: number; // liczba zgłoszeń (kopii od różnych autorów i od tego samego)
  authors: number; // niezależni autorzy
  denies: number; // unikalni autorzy „Już nieaktualne” (DENY), −1 każdy
  score: number;
  label: CredibilityLabel;
  injured: boolean;
  firstTs: number;
  lastTs: number;
  reportIds: string[]; // krótkie id zgłoszeń (hex 16)
  hopsMin?: number;
  via?: string[];
  assigned?: Assigned;
  closed?: 'resolved' | 'authors';
};

export function labelFor(score: number): CredibilityLabel {
  return score >= 2 ? 'verified' : score > 0 ? 'uncertain' : 'false_alarm';
}

type Draft = {
  first: Event;
  firstPos?: Pos;
  pos?: Pos;
  uncertain: boolean;
  members: Event[];
  lastTs: number;
};

/**
 * Incydenty z `HAZARD`. Domyślnie tylko aktywne; `includeClosed` zwraca też zamknięte
 * (z polem `closed`). SOS nie łączymy (każdy SOS to osobna osoba): zob. `sosList`.
 */
export function incidents(events: Iterable<Event>, o: StateOptions & { includeClosed?: boolean }): Incident[] {
  const all = sorted(events);
  const updates = locationUpdates(all);
  const drafts: Draft[] = [];

  for (const h of all) {
    if (h.type !== 'HAZARD') continue;
    const category = h.data.category as HazardCategory;
    if (!(category in CATEGORY_WINDOW_MS)) continue;
    const own = posOf(h);
    const pos = bestPos([...(own ? [own] : []), ...(updates.get(h.id) ?? [])]);
    const joinable = pos !== undefined && reportRadius(pos, h.ts) <= MERGE_RADIUS_M;

    const target = joinable
      ? drafts.find(
          (d) =>
            !d.uncertain &&
            d.first.data.category === category &&
            h.ts - d.lastTs <= CATEGORY_WINDOW_MS[category] &&
            distanceM(d.firstPos!, pos) <= MERGE_RADIUS_M,
        )
      : undefined;

    if (target) {
      target.members.push(h);
      target.lastTs = Math.max(target.lastTs, h.ts);
      target.pos = bestPos([target.pos!, pos!]);
    } else {
      drafts.push({ first: h, firstPos: joinable ? pos : undefined, pos, uncertain: !joinable, members: [h], lastTs: h.ts });
    }
  }

  const injuredRefs = new Set<string>();
  for (const e of all) if (e.type === 'SURVEY' && e.data.injured === true) {
    const r = refHex(e);
    if (r) injuredRefs.add(r);
  }
  const denyBy = new Map<string, Set<string>>(); // ref → autorzy DENY
  for (const e of all) if (e.type === 'DENY') {
    const r = refHex(e);
    if (r) denyBy.set(r, (denyBy.get(r) ?? new Set<string>()).add(e.author));
  }
  const closes = validCloses(all, o.trustedNodes);
  const assigns: Map<string, Assignment> = assignments(all, o.trustedNodes);

  const out: Incident[] = [];
  for (const d of drafts) {
    const ids = d.members.map((m) => m.id);
    const authors = new Set(d.members.map((m) => m.author));
    // +1 za niezależnego autora (przeskoki nie podnoszą wyniku), −1 za unikalnego autora DENY do dowolnego
    // zgłoszenia incydentu. DENY od autora zgłoszenia też się liczy: LOGIKA.md, pkt 4, tego nie wyklucza
    // (pytanie otwarte w W-07.2); przycisk na telefonie jest tylko przy cudzych zgłoszeniach.
    const deniers = new Set(ids.flatMap((id) => [...(denyBy.get(id) ?? [])]));
    const score = authors.size - deniers.size;
    const resolved = ids.some((id) => closes.get(id)?.by === 'node');
    const allAuthorsClosed = d.members.every((m) => closes.get(m.id)?.by === 'author');
    const closed = resolved ? 'resolved' : allAuthorsClosed ? 'authors' : undefined;
    if (closed && !o.includeClosed) continue;

    const metas = ids.map((id) => o.meta?.get(id)).filter((m) => m !== undefined);
    const hops = metas.map((m) => m.hops).filter((x): x is number => typeof x === 'number');
    const via = [...new Set(metas.map((m) => m.via).filter((x): x is string => typeof x === 'string'))].sort();
    const a = assignedFor(ids, assigns);

    out.push({
      id: d.first.id,
      category: d.first.data.category as HazardCategory,
      ...(d.pos ? { pos: d.pos } : {}),
      uncertain: d.uncertain,
      reports: d.members.length,
      authors: authors.size,
      denies: deniers.size,
      score,
      label: labelFor(score),
      injured: ids.some((id) => injuredRefs.has(id)),
      firstTs: d.first.ts,
      lastTs: d.lastTs,
      reportIds: ids.map((id) => shortIdHex(id)),
      ...(hops.length ? { hopsMin: Math.min(...hops) } : {}),
      ...(via.length ? { via } : {}),
      ...(a ? { assigned: { team: a.team, teamName: a.teamName, at: a.at, id: a.id } } : {}),
      ...(closed ? { closed } : {}),
    });
  }
  return out;
}

/** Jednozdaniowy powód wiarygodności dla sztabu i telefonu. */
export function credibilityText(i: Pick<Incident, 'label' | 'authors'> & { denies?: number }): string {
  const d = i.denies ?? 0;
  const denied = d ? `, ${d} × „już nieaktualne”` : '';
  if (i.label === 'verified') return `zweryfikowany (${i.authors} ${i.authors < 5 ? 'niezależne zgłoszenia' : 'niezależnych zgłoszeń'}${denied})`;
  if (i.label === 'false_alarm') return d ? `fałszywy alarm (${d} × „już nieaktualne”)` : 'fałszywy alarm';
  return d ? `niepewne (${i.authors} ${i.authors === 1 ? 'zgłoszenie' : i.authors < 5 ? 'zgłoszenia' : 'zgłoszeń'}${denied})` : 'niepewne (1 zgłoszenie)';
}

/** Incydent, do którego należy zgłoszenie (po pełnym albo krótkim id). */
export function incidentOf(list: readonly Incident[], reportId: string): Incident | undefined {
  const id8 = reportId.slice(0, 16);
  return list.find((i) => i.reportIds.includes(id8));
}
