// Reakcja (LOGIKA.md, pkt 3a): najnowsze ASSIGN dla każdego ref, tylko od zaufanych węzłów.
import { toHex } from '../bytes.ts';
import { shortIdHex } from '../codec.ts';
import type { Event } from '../events.ts';
import { refHex, sorted, type Assigned } from './common.ts';

export type Assignment = Assigned & { ref: string; also: string[] };

/** ref (hex 64) → najnowszy przydział według (ts, id), z nazwą ekipy z `TEAM`. */
export function assignments(events: Iterable<Event>, trustedNodes: ReadonlySet<string>): Map<string, Assignment> {
  const all = sorted(events);
  const teams = new Map<string, string>(); // id8 TEAM → nazwa
  for (const e of all) if (e.type === 'TEAM') teams.set(shortIdHex(e.id), String(e.data.name));
  const out = new Map<string, Assignment>();
  for (const e of all) {
    if (e.type !== 'ASSIGN' || !trustedNodes.has(e.author)) continue;
    const ref = refHex(e);
    const team = e.data.team instanceof Uint8Array ? toHex(e.data.team) : undefined;
    if (!ref || !team) continue;
    const also = Array.isArray(e.data.also) ? e.data.also.filter((x): x is Uint8Array => x instanceof Uint8Array).map((x) => toHex(x)) : [];
    // posortowane rosnąco: późniejsze nadpisuje
    out.set(ref, { id: e.id, ref, team, teamName: teams.get(team) ?? 'ekipa', at: e.ts, also });
  }
  return out;
}

/** Najnowszy przydział, który wskazuje którekolwiek z podanych zgłoszeń (przez ref albo also). */
export function assignedFor(reportIds: readonly string[], all: ReadonlyMap<string, Assignment>): Assignment | undefined {
  const ids = new Set(reportIds);
  const ids8 = new Set(reportIds.map((x) => x.slice(0, 16)));
  let best: Assignment | undefined;
  for (const a of all.values()) {
    if (!ids.has(a.ref) && !a.also.some((x) => ids8.has(x))) continue;
    if (!best || a.at > best.at || (a.at === best.at && a.id > best.id)) best = a;
  }
  return best;
}
