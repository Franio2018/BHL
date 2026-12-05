// Obraz sytuacji na telefonie (LOGIKA.md, pkt 7; W-12.3): migawki zaufanych węzłów + torba.
// Migawka daje gotowe incydenty i stan punktów z chwili `gen`; torba dokłada to, czego węzeł
// jeszcze nie widział (zdarzenia, których id8 nie ma w `acked` ani w `reportIds` migawki).
import { shortIdHex } from '../codec.ts';
import type { Event, PointStatus } from '../events.ts';
import type { SignedSnapshot } from '../signed-snapshot.ts';
import { assignments } from './assignments.ts';
import { refHex, sorted, type Assigned, type MetaMap } from './common.ts';
import { forecast } from './forecast.ts';
import { distanceM } from './geo.ts';
import { CATEGORY_WINDOW_MS, incidents, labelFor, MERGE_RADIUS_M, type Incident } from './incidents.ts';
import { points, type PointState, type Stock } from './points.ts';

export type MergeOptions = {
  trustedNodes: ReadonlySet<string>;
  seedAuthors?: ReadonlySet<string>;
  meta?: MetaMap;
};

export type Situation = {
  incidents: Incident[];
  points: PointState[];
  /** id8 zdarzeń, które obejmuje migawka (dotarły do węzła). */
  covered: ReadonlySet<string>;
  /** Najnowsza użyta migawka (`gen`), jeśli była. */
  snapshotGen?: number;
};

const STOCK_KEYS = ['water', 'food', 'fuel', 'meds'] as const;

/** Najnowsza migawka każdego zaufanego węzła (po `gen`). */
function latestSnapshots(snapshots: readonly SignedSnapshot[], trusted: ReadonlySet<string>): SignedSnapshot[] {
  const byNode = new Map<string, SignedSnapshot>();
  for (const s of snapshots) {
    if (!trusted.has(s.node)) continue;
    const prev = byNode.get(s.node);
    if (!prev || s.gen > prev.gen) byNode.set(s.node, s);
  }
  return [...byNode.values()].sort((a, b) => a.gen - b.gen);
}

function newer(a: Assigned | undefined, b: Assigned | undefined): Assigned | undefined {
  if (!a) return b;
  if (!b) return a;
  return b.at > a.at || (b.at === a.at && b.id > a.id) ? b : a;
}

/**
 * `events`: torba telefonu i dane startowe (`POINT`, `TEAM`). Bez migawek wynik = `incidents()` i `points()`
 * na samej torbie. Ograniczenie (slajd): widok `resident` nie ma kluczy autorów, więc autor, którego jedno
 * zgłoszenie jest w migawce, a drugie tylko w torbie, liczy się dwa razy, dopóki węzeł nie przyśle nowej migawki.
 */
export function merge(snapshots: readonly SignedSnapshot[], events: readonly Event[], o: MergeOptions): Situation {
  const snaps = latestSnapshots(snapshots, o.trustedNodes);
  const all = sorted(events);

  // 1. incydenty i punkty z migawek (nowsza migawka wygrywa przy tym samym id)
  const snapInc = new Map<string, Incident>();
  const snapPts = new Map<string, PointState>();
  const covered = new Set<string>();
  for (const s of snaps) {
    for (const a of s.acked ?? []) covered.add(shortIdHex(a));
    for (const i of s.incidents as Incident[]) {
      snapInc.set(i.id, { ...i, reportIds: [...i.reportIds] });
      for (const r of i.reportIds) covered.add(r);
    }
    for (const p of s.points as PointState[]) snapPts.set(p.id, { ...p, stock: { ...p.stock } });
  }

  // 2. zdarzenia z torby, których migawka nie obejmuje. HAZARD tylko po `reportIds`: zgłoszenie, które
  // węzeł ma (`acked`), a którego w migawce nie ma (pusta treść, limit incydentów), zostaje na mapie z torby.
  const inReports = new Set<string>();
  for (const i of snapInc.values()) for (const r of i.reportIds) inReports.add(r);
  const fresh = all.filter((e) => !(e.type === 'HAZARD' ? inReports : covered).has(shortIdHex(e.id)));
  const reportOf = new Map<string, Incident>(); // id8 zgłoszenia → incydent z migawki
  for (const i of snapInc.values()) for (const r of i.reportIds) reportOf.set(r, i);
  const snapRef = (e: Event) => {
    const r = refHex(e);
    return r ? reportOf.get(r.slice(0, 16)) : undefined;
  };

  // 3a. zmiany do incydentów z migawki: ranni, DENY, ASSIGN, CLOSE
  const deniers = new Map<string, Set<string>>();
  const removed = new Set<string>();
  const assigns = assignments(all, o.trustedNodes);
  for (const e of fresh) {
    const i = snapRef(e);
    if (!i) continue;
    if (e.type === 'SURVEY' && e.data.injured === true) i.injured = true;
    else if (e.type === 'DENY') deniers.set(i.id, (deniers.get(i.id) ?? new Set<string>()).add(e.author));
    else if (e.type === 'CLOSE' && o.trustedNodes.has(e.author) && e.data.reason === 'resolved') removed.add(i.id);
  }
  for (const a of assigns.values()) {
    for (const r of [a.ref.slice(0, 16), ...a.also]) {
      const i = reportOf.get(r);
      if (i && !covered.has(shortIdHex(a.id))) {
        const got = newer(i.assigned, { team: a.team, teamName: a.teamName, at: a.at, id: a.id });
        if (got) i.assigned = got;
      }
    }
  }
  for (const [id, who] of deniers) {
    const i = snapInc.get(id)!;
    i.denies += who.size;
    i.score -= who.size;
    i.label = labelFor(i.score);
  }

  // 3b. incydenty z torby; ten, który pasuje do incydentu z migawki (kategoria, ≤ 200 m, okno), dołącza do niego
  const out: Incident[] = [];
  const own = incidents(fresh.concat(all.filter((e) => e.type === 'TEAM' || e.type === 'ASSIGN' || e.type === 'CLOSE')), {
    trustedNodes: o.trustedNodes,
    ...(o.meta ? { meta: o.meta } : {}),
  });
  for (const b of own) {
    const target = b.pos && !b.uncertain
      ? [...snapInc.values()].find(
          (s) =>
            !removed.has(s.id) && s.category === b.category && s.pos && !s.uncertain &&
            distanceM(s.pos, b.pos!) <= MERGE_RADIUS_M && b.firstTs - s.lastTs <= CATEGORY_WINDOW_MS[s.category],
        )
      : undefined;
    if (!target) {
      out.push(b);
      continue;
    }
    target.reports += b.reports;
    target.authors += b.authors;
    target.denies += b.denies;
    target.score += b.score;
    target.label = labelFor(target.score);
    target.injured ||= b.injured;
    target.lastTs = Math.max(target.lastTs, b.lastTs);
    target.reportIds.push(...b.reportIds.filter((r) => !target.reportIds.includes(r)));
    if (b.hopsMin !== undefined) target.hopsMin = Math.min(target.hopsMin ?? Infinity, b.hopsMin);
    if (b.via) target.via = [...new Set([...(target.via ?? []), ...b.via])].sort();
    const got = newer(target.assigned, b.assigned);
    if (got) target.assigned = got;
  }
  const incidentsOut = [...[...snapInc.values()].filter((i) => !removed.has(i.id)), ...out];

  // 4. punkty: stan z migawki + nieobjęte STOCK_DELTA i POINT_STATUS; punkty spoza migawki z danych startowych
  const local = points(all, o.seedAuthors ? { seedAuthors: o.seedAuthors } : {});
  const pts: PointState[] = [];
  for (const p of snapPts.values()) {
    let statusTs = p.updatedAt;
    for (const e of fresh) {
      if (refHex(e) !== p.id) continue;
      if (e.type === 'STOCK_DELTA' && typeof e.data.delta === 'number') {
        const r = e.data.resource;
        if (r === 'people') p.people += e.data.delta;
        else if ((STOCK_KEYS as readonly unknown[]).includes(r)) p.stock[r as keyof Stock] += e.data.delta;
        else continue;
        p.updatedAt = Math.max(p.updatedAt, e.ts);
      } else if (e.type === 'POINT_STATUS' && typeof e.data.status === 'string' && e.ts > statusTs) {
        statusTs = e.ts;
        p.status = e.data.status as PointStatus;
        p.updatedAt = Math.max(p.updatedAt, e.ts);
      }
    }
    for (const k of STOCK_KEYS) p.stock[k] = Math.max(0, p.stock[k]);
    p.people = Math.max(0, p.people);
    const f = forecast(p);
    if (f) p.forecast = f;
    else delete p.forecast;
    pts.push(p);
  }
  for (const p of local) if (!snapPts.has(p.id)) pts.push(p);

  return {
    incidents: incidentsOut,
    points: pts,
    covered,
    ...(snaps.length ? { snapshotGen: snaps.at(-1)!.gen } : {}),
  };
}
