// Obraz sytuacji na telefonie: merge(migawki, torba) (W-12.3, LOGIKA.md, pkt 7).
// Czyste funkcje (testowane w app/test); hooki z API są w hooks.ts.
import {
  assignedFor, assignments, decodeSnapshot, incidentOf, incidents, merge, toHex, validCloses,
  type Event, type EventMeta, type Incident, type PointState, type SignedSnapshot, type Situation,
} from '@iskra/core';
import type { BagItem, Fix, LinkName, MeshStatus } from './api/mesh.ts';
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
  status: 'held' | 'waiting' | 'delivered' | 'assigned' | 'closed';
  deliveredAt?: number;
  /** Ważne CLOSE (W-10.1, W-15.5): moje safe/mistake albo resolved od węzła. */
  closed?: { by: 'author' | 'node'; reason: string; at: number };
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
  const all = [...seed, ...bag.map((b) => b.event)];
  const closes = validCloses(all, trustedNodes);
  // Węzeł zamyka incydent jednym CLOSE do jego id (najstarszego zgłoszenia), niekoniecznie mojego.
  let closedIncidents: Incident[] | undefined;
  const closedByIncident = (id: string) => {
    closedIncidents ??= incidents(all, { trustedNodes, includeClosed: true }).filter((i) => i.closed === 'resolved');
    const inc = closedIncidents.find((i) => i.reportIds.includes(id.slice(0, 16)));
    return inc ? closes.get(all.find((e) => e.id.startsWith(inc.id.slice(0, 16)))?.id ?? '') : undefined;
  };
  const out: MyReport[] = [];
  for (const item of bag) {
    const t = item.event.type;
    if (!item.own || (t !== 'SOS' && t !== 'HAZARD')) continue;
    const closed = closes.get(item.event.id) ?? (t === 'HAZARD' ? closedByIncident(item.event.id) : undefined);
    const a = t === 'HAZARD' ? incidentOf(list, item.event.id)?.assigned : assignedFor([item.event.id], assigns);
    const deliveredAt =
      item.deliveredAt ?? (reached?.snapshotGen !== undefined && reached.covered.has(item.event.id.slice(0, 16)) ? reached.snapshotGen : undefined);
    const status = closed ? 'closed' : a ? 'assigned' : deliveredAt ? 'delivered' : item.holdUntil && item.holdUntil > now ? 'held' : 'waiting';
    out.push({
      item,
      kind: t,
      status,
      ...(deliveredAt ? { deliveredAt } : {}),
      ...(a ? { assigned: { teamName: a.teamName, at: a.at, id: a.id } } : {}),
      ...(closed ? { closed } : {}),
    });
  }
  return out.sort((x, y) => y.item.event.ts - x.item.event.ts);
}

/** „przekazano 1 telefonowi”, „przekazano 2 telefonom” (W-06.7). */
export function relayedText(n: number): string {
  return `przekazano ${n} ${n === 1 ? 'telefonowi' : 'telefonom'}`;
}

/** Pozycja do podyktowania dyspozytorowi 112 (W-05.9): 5 miejsc po przecinku, ±m, wiek fixu. */
export function dictatePosition(fix: Fix | undefined, now: number): { lat: string; lon: string; acc: string; age: string } | undefined {
  if (!fix) return undefined;
  const deg = (v: number, pos: string, neg: string) => `${Math.abs(v).toFixed(5)} ${v >= 0 ? pos : neg}`;
  const ageMs = Math.max(0, now - fix.ts);
  return {
    lat: deg(fix.lat, 'N', 'S'),
    lon: deg(fix.lon, 'E', 'W'),
    acc: `±${Math.round(fix.accuracy)} m`,
    age: ageMs < 60_000 ? 'aktualna' : `sprzed ${ago(ageMs).replace(/ temu$/, '')}`,
  };
}

export type ChannelState = 'off' | 'trying' | 'sent' | 'confirmed';
export type ChannelRow = { name: LinkName; icon: string; label: string; state: ChannelState; text: string };

const CHANNEL: Record<LinkName, { icon: string; label: string }> = {
  mesh: { icon: '📡', label: 'Telefony obok' },
  node: { icon: '🌐', label: 'Węzeł / internet' },
  lora: { icon: '📻', label: 'LoRa' },
  sms: { icon: '✉️', label: 'SMS' },
  beacon: { icon: '🔦', label: 'Latarnia' },
};

/**
 * Stan każdego kanału na ekranie czekania (W-05.7, INTERFEJS.md, pkt 3): nieaktywny / próbuje /
 * wysłano / potwierdzone. Kanały, których wtyczka nie zgłasza, są „nieaktywne” (np. brak modułu LoRa).
 */
export function channelRows(status: Pick<MeshStatus, 'peersNearby' | 'node' | 'links'> | undefined, item: Pick<BagItem, 'deliveredAt' | 'relayedTo'>): ChannelRow[] {
  const link = (n: LinkName) => status?.links.find((l) => l.name === n);
  const confirmed = item.deliveredAt !== undefined;
  return (Object.keys(CHANNEL) as LinkName[]).map((name) => {
    const l = link(name);
    let state: ChannelState;
    let text: string;
    if (name === 'mesh') {
      const peers = status?.peersNearby ?? 0;
      const relayed = item.relayedTo ?? 0;
      state = relayed > 0 ? 'sent' : !l || l.state === 'off' ? 'off' : 'trying';
      text = relayed > 0 ? relayedText(relayed) : state === 'off' ? 'wyłączone' : peers > 0 ? `${peers} w zasięgu` : 'szukam…';
    } else if (name === 'node') {
      state = confirmed ? 'confirmed' : status?.node.reachable ? 'sent' : !l || l.state === 'off' ? 'off' : 'trying';
      text = confirmed ? `✓ potwierdzone ${hhmm(item.deliveredAt!)}` : state === 'sent' ? 'wysyłam' : state === 'off' ? 'brak' : 'szukam węzła…';
    } else {
      state = !l || l.state === 'off' ? 'off' : l.state === 'working' ? 'sent' : l.state === 'error' ? 'off' : 'trying';
      text = l?.detail ?? (state === 'off' ? (name === 'lora' ? 'brak modułu' : 'nieaktywny') : state === 'sent' ? (name === 'beacon' ? 'nadaje' : 'wysłano') : 'próbuje');
    }
    return { name, ...CHANNEL[name], state, text };
  });
}

/** Tekst statusu na liście „Moje”. */
export function statusText(r: MyReport): string {
  switch (r.status) {
    case 'held':
      return 'zapisane · można cofnąć';
    case 'waiting':
      return r.item.relayedTo ? `${relayedText(r.item.relayedTo)} · czeka na sztab` : 'czeka na kontakt ze sztabem';
    case 'delivered':
      return `✓ dotarło do sztabu ${hhmm(r.deliveredAt!)}`;
    case 'assigned':
      return `🚑 ekipa w drodze: ${r.assigned!.teamName} (${hhmm(r.assigned!.at)})`;
    case 'closed':
      return closedText(r.closed!);
  }
}

/** Moje zgłoszenia, które jeszcze nie dotarły do sztabu (bez czasu na „Cofnij”). */
export type Waiting = { sos: number; reports: number };

/**
 * Ile moich SOS i zgłoszeń czeka na sztab. Odpowiedzi z ankiety, zamknięcia i cudze zdarzenia, które
 * telefon niesie dla innych, się nie liczą: mieszkańca obchodzą jego zgłoszenia (cudze są w Łączności).
 */
export function waitingMine(bag: readonly BagItem[], now: number): Waiting {
  const w: Waiting = { sos: 0, reports: 0 };
  for (const b of bag) {
    if (!b.own || b.deliveredAt !== undefined || (b.holdUntil !== undefined && b.holdUntil > now)) continue;
    if (b.event.type === 'SOS') w.sos++;
    else if (b.event.type === 'HAZARD') w.reports++;
  }
  return w;
}

/** „1 SOS”, „2 zgłoszenia”, „1 SOS i 3 zgłoszenia”; pusto, gdy nic nie czeka. */
export function waitingText(w: Waiting): string {
  const parts: string[] = [];
  if (w.sos) parts.push(`${w.sos} SOS`);
  if (w.reports) parts.push(`${w.reports} ${plural(w.reports, 'zgłoszenie', 'zgłoszenia', 'zgłoszeń')}`);
  return parts.join(' i ');
}

/**
 * Pasek sieci (W-25.1, INTERFEJS.md, pkt 6), jedna linia:
 * „🌐 połączono ze sztabem · wszystko dostarczone”, „🌐 połączono ze sztabem · wysyłam 1 SOS”,
 * „📡 3 telefony obok · czeka na sztab: 1 SOS · sztab: 14 min temu”,
 * „📡 nikogo w pobliżu · sztab: 2 h temu”, „🔋 tryb oszczędny · szukam rzadziej”.
 */
export function networkBar(s: Pick<MeshStatus, 'mode' | 'peersNearby' | 'node'>, now: number, waiting: Waiting = { sos: 0, reports: 0 }): string {
  if (s.mode === 'saver') return '🔋 tryb oszczędny · szukam rzadziej';
  const wait = waitingText(waiting);
  if (s.node.reachable) return `🌐 połączono ze sztabem · ${wait ? `wysyłam ${wait}` : 'wszystko dostarczone'}`;
  const peers = s.peersNearby ? `${s.peersNearby} ${plural(s.peersNearby, 'telefon', 'telefony', 'telefonów')} obok` : 'nikogo w pobliżu';
  const hq = s.node.lastAckAt !== undefined ? `sztab: ${ago(now - s.node.lastAckAt)}` : 'sztab: jeszcze bez kontaktu';
  return ['📡 ' + peers, wait && `czeka na sztab: ${wait}`, hq].filter(Boolean).join(' · ');
}

/** „📡 z sieci telefonów, 1 przeskok” (W-12.2). */
export function meshBadge(hops: number): string {
  return `📡 z sieci telefonów, ${hops} ${plural(hops, 'przeskok', 'przeskoki', 'przeskoków')}`;
}

/** „2 osoby”, „5 osób”. */
export function persons(n: number): string {
  return `${n} ${plural(n, 'osoba', 'osoby', 'osób')}`;
}

/** „zamknięte · jestem bezpieczny” / „· pomyłka” / „zamknięte przez sztab 14:30” (W-10.1, W-15.5). */
export function closedText(c: { by: 'author' | 'node'; reason: string; at: number }): string {
  if (c.by === 'node') return `✓ zamknięte przez sztab ${hhmm(c.at)}`;
  return c.reason === 'safe' ? 'zamknięte · jestem bezpieczny' : 'zamknięte · pomyłka';
}