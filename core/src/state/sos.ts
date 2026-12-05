// Lista SOS (widok `staff`, LOGIKA.md, pkt 3–3a). Każdy SOS osobno, bez łączenia.
import type { Event, Pos } from '../events.ts';
import { assignedFor, assignments } from './assignments.ts';
import { locationUpdates, posOf, refHex, sorted, validCloses, type Assigned, type StateOptions } from './common.ts';
import { bestPos } from './geo.ts';

export type SosState = {
  id: string;
  author: string; // tylko widok `staff`
  pos?: Pos;
  battery?: number;
  injured?: boolean;
  people?: number;
  what?: string;
  ts: number;
  via?: string;
  hops?: number;
  status: 'received' | 'assigned' | 'closed';
  assigned?: Assigned;
  closedReason?: string;
};

export function sosList(events: Iterable<Event>, o: StateOptions & { includeClosed?: boolean }): SosState[] {
  const all = sorted(events);
  const updates = locationUpdates(all);
  const closes = validCloses(all, o.trustedNodes);
  const assigns = assignments(all, o.trustedNodes);
  const surveys = new Map<string, Event[]>();
  for (const e of all) if (e.type === 'SURVEY') {
    const r = refHex(e);
    if (r) surveys.set(r, [...(surveys.get(r) ?? []), e]);
  }

  const out: SosState[] = [];
  for (const s of all) {
    if (s.type !== 'SOS') continue;
    const close = closes.get(s.id);
    if (close && !o.includeClosed) continue;
    const own = posOf(s);
    const pos = bestPos([...(own ? [own] : []), ...(updates.get(s.id) ?? [])]);
    // ankieta: tylko od autora SOS; późniejsza odpowiedź nadpisuje
    const sv = (surveys.get(s.id) ?? []).filter((x) => x.author === s.author);
    const injured = sv.some((x) => x.data.injured === true) ? true : sv.some((x) => x.data.injured === false) ? false : undefined;
    const people = sv.map((x) => x.data.people).filter((x): x is number => typeof x === 'number').at(-1);
    const what = sv.map((x) => x.data.what).filter((x): x is string => typeof x === 'string').at(-1);
    const meta = o.meta?.get(s.id);
    const a = assignedFor([s.id], assigns);
    out.push({
      id: s.id,
      author: s.author,
      ...(pos ? { pos } : {}),
      ...(typeof s.data.battery === 'number' ? { battery: s.data.battery } : {}),
      ...(injured !== undefined ? { injured } : {}),
      ...(people !== undefined ? { people } : {}),
      ...(what !== undefined ? { what } : {}),
      ts: s.ts,
      ...(meta?.via ? { via: meta.via } : {}),
      ...(meta?.hops !== undefined ? { hops: meta.hops } : {}),
      status: close ? 'closed' : a ? 'assigned' : 'received',
      ...(a ? { assigned: { team: a.team, teamName: a.teamName, at: a.at, id: a.id } } : {}),
      ...(close ? { closedReason: close.reason } : {}),
    });
  }
  return out;
}
