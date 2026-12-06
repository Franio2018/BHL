// Obraz sytuacji sztabu z dziennika węzła (widok `staff`). Czyste funkcje, testy w dashboard/test.
import {
  credibilityText, decodeWire, DEFAULT_NORMS, fromBase64, incidents, isStalePos, points, radius, shortIdHex, sosList,
  type Event, type EventMeta, type HazardCategory, type Incident, type PointKind, type PointState, type Pos, type SosState,
} from '@iskra/core';

/** Element `items` z WebSocket `/ws` (server/README.md). */
export type NodeEventJson = { id: string; raw: string; via: string; hops: number; receivedAt: number };

export type Log = { events: Event[]; meta: Map<string, EventMeta & { receivedAt: number }> };

export function emptyLog(): Log {
  return { events: [], meta: new Map() };
}

/** Dokłada zdarzenia z węzła (zbiór po id). `full` zastępuje cały dziennik. */
export function addItems(log: Log, items: NodeEventJson[], full = false): Log {
  const byId = new Map(full ? [] : log.events.map((e) => [e.id, e]));
  const meta = new Map(full ? [] : log.meta);
  for (const it of items) {
    if (byId.has(it.id)) continue;
    try {
      const e = decodeWire(fromBase64(it.raw));
      byId.set(e.id, e);
      meta.set(e.id, { via: it.via, hops: it.hops, receivedAt: it.receivedAt });
    } catch {
      /* węzeł zapisał tylko poprawne; nieczytelne pomijamy */
    }
  }
  return { events: [...byId.values()], meta };
}

export const CATEGORY: Record<HazardCategory, { icon: string; label: string }> = {
  fire: { icon: '🔥', label: 'Pożar' },
  flood: { icon: '🌊', label: 'Zalanie' },
  collapse: { icon: '🏚️', label: 'Zawalenie' },
  gas: { icon: '☣️', label: 'Wyciek gazu' },
  roadblock: { icon: '🚧', label: 'Blokada drogi' },
  accident: { icon: '🚗', label: 'Wypadek' },
};

export const POINT_KIND: Record<PointKind, { icon: string; label: string }> = {
  water: { icon: '💧', label: 'Woda' },
  power: { icon: '⚡', label: 'Prąd' },
  shelter: { icon: '🏠', label: 'Schronienie' },
  pharmacy: { icon: '💊', label: 'Apteka' },
};

const VIA_LABEL: Record<string, string> = { mesh: 'mesh', node: 'węzeł', lora: 'LoRa', sms: 'SMS', beacon: 'latarnię BLE' };

function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const d = n % 10;
  const t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
}

/** „przyszło przez mesh, 1 przeskok”, „bezpośrednio z telefonu”, „przyszło przez LoRa”. */
export function channelText(via: readonly string[] | string | undefined, hops: number | undefined): string {
  const list = (Array.isArray(via) ? via : via ? [via] : []) as string[];
  if ((hops ?? 0) > 0) return `przyszło przez mesh, ${hops} ${plural(hops!, 'przeskok', 'przeskoki', 'przeskoków')}`;
  const far = list.filter((v) => v !== 'node' && v !== 'mesh');
  if (far.length) return `przyszło przez ${far.map((v) => VIA_LABEL[v] ?? v).join(', ')}`;
  return 'bezpośrednio z telefonu';
}

export function hhmm(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export type UrgentItem = {
  kind: 'sos' | 'incident';
  id: string; // ref dla ASSIGN i CLOSE
  cls: number; // klasa priorytetu (LOGIKA.md, pkt 1)
  ts: number;
  title: string;
  medical: boolean;
  details: string[]; // „2 zgłoszenia”, „zweryfikowany (…)”, kanał
  pos?: Pos;
  also: string[]; // krótkie id innych zgłoszeń incydentu (najwyżej 2) dla ASSIGN
  assigned?: { team: string; teamName: string; at: number };
  incident?: Incident;
  sos?: SosState;
};

/** Odpowiedź „Co się stało?” z ankiety po SOS (W-49.1); kody jak w `app/src/labels.ts`. */
const SOS_WHAT: Record<string, string> = {
  trapped: '🧱 uwięzieni',
  injury: '🩸 uraz, wypadek',
  illness: '❤️ nagła choroba',
  fire: '🔥 pożar, dym',
  flood: '🌊 zalanie',
  other: '❓ coś innego',
};

/** „Ile osób potrzebuje pomocy?”: 1, 2, 3 (= 3–5), 6 (= więcej). */
export function peopleText(n: number): string {
  return n >= 6 ? 'osób: 6 lub więcej' : n >= 3 ? 'osób: 3–5' : `osób: ${n}`;
}

function agoText(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return 'przed chwilą';
  if (min < 60) return `${min} min temu`;
  const h = Math.floor(min / 60);
  return h < 48 ? `${h} h temu` : `${Math.floor(h / 24)} dni temu`;
}

/**
 * Wiek fixu przy SOS (W-37.4): „pozycja 3 min temu, ±262 m” (promień = radius(pos, teraz), jak okrąg
 * na mapie); po 15 min „📍 ostatnio widziany 40 min temu, ±3,4 km”.
 */
export function positionText(pos: Pos, now: number): string {
  const r = Math.round(radius(pos, now));
  const acc = r >= 1000 ? `±${(r / 1000).toFixed(1).replace('.', ',')} km` : `±${r} m`;
  const age = agoText(Math.max(0, now - pos.fixTs));
  return isStalePos(pos, now) ? `📍 ostatnio widziany ${age}, ${acc}` : `pozycja ${age}, ${acc}`;
}

/**
 * „Zamknij” (W-37.6): CLOSE {resolved} od węzła do każdego zgłoszenia incydentu, nie tylko do jego id.
 * Telefony po NODE_ACK nie niosą cudzych zgłoszeń, więc każdy autor musi dostać CLOSE ze swoim id (W-15.5).
 */
export function closeRefs(it: Pick<UrgentItem, 'id' | 'incident'>): string[] {
  const short = shortIdHex(it.id);
  return [it.id, ...(it.incident?.reportIds ?? []).filter((x) => x !== short)];
}

/**
 * Panel „pilne” (W-37.3): klasa priorytetu (SOS 0, incydent z rannymi 1, reszta 3), w klasie
 * pozycje bez przydziału nad przydzielonymi (LOGIKA.md, pkt 3a), potem starsze najpierw.
 */
export function urgentList(log: Log, trustedNodes: ReadonlySet<string>, now?: number): UrgentItem[] {
  const opts = { trustedNodes, meta: log.meta };
  const out: UrgentItem[] = [];
  for (const s of sosList(log.events, opts)) {
    out.push({
      kind: 'sos',
      id: s.id,
      cls: 0,
      ts: s.ts,
      title: '🆘 SOS',
      medical: s.injured === true,
      details: [
        ...(s.what ? [SOS_WHAT[s.what] ?? s.what] : []),
        ...(s.injured ? ['🩹 ranni'] : []),
        ...(s.people !== undefined ? [peopleText(s.people)] : []),
        ...(s.battery !== undefined ? [`bateria ${s.battery}%`] : []),
        ...(s.pos ? (now !== undefined ? [positionText(s.pos, now)] : []) : ['brak pozycji']),
        channelText(s.via, s.hops),
      ],
      ...(s.pos ? { pos: s.pos } : {}),
      also: [],
      ...(s.assigned ? { assigned: { team: s.assigned.team, teamName: s.assigned.teamName, at: s.assigned.at } } : {}),
      sos: s,
    });
  }
  const hopsBy8 = new Map<string, number>();
  for (const [id, m] of log.meta) if (m.hops !== undefined) hopsBy8.set(id.slice(0, 16), m.hops);
  for (const i of incidents(log.events, opts)) {
    const c = CATEGORY[i.category];
    // ile przeskoków miało zgłoszenie, które przyszło przez mesh (najkrótsza droga przez telefony)
    const meshHops = i.reportIds.map((x) => hopsBy8.get(x) ?? 0).filter((h) => h > 0);
    out.push({
      kind: 'incident',
      id: i.id,
      cls: i.injured ? 1 : 3,
      ts: i.firstTs,
      title: `${c.icon} ${c.label}`,
      medical: i.injured,
      details: [
        ...(i.injured ? ['🩹 medyczny'] : []),
        `${i.reports} ${plural(i.reports, 'zgłoszenie', 'zgłoszenia', 'zgłoszeń')}`,
        credibilityText(i),
        channelText(i.via, meshHops.length ? Math.min(...meshHops) : 0),
        ...(i.pos ? [] : ['miejsce nieznane']),
      ],
      ...(i.pos ? { pos: i.pos } : {}),
      also: i.reportIds.filter((x) => x !== shortIdHex(i.id)).slice(0, 2),
      ...(i.assigned ? { assigned: { team: i.assigned.team, teamName: i.assigned.teamName, at: i.assigned.at } } : {}),
      incident: i,
    });
  }
  return out.sort((a, b) => a.cls - b.cls || Number(!!a.assigned) - Number(!!b.assigned) || a.ts - b.ts || (a.id < b.id ? -1 : 1));
}

const RES = { water: ['woda', 'l'], food: ['żywność', 'racji'], fuel: ['paliwo', 'l'], meds: ['leki', 'op.'] } as const;

/** „woda 85 l · leki 40 op.” */
export function stockLine(p: PointState): string {
  return (Object.keys(RES) as (keyof typeof RES)[])
    .filter((k) => p.stock[k] > 0)
    .map((k) => `${RES[k][0]} ${p.stock[k]} ${RES[k][1]}`)
    .join(' · ') || 'brak zapasów';
}

/**
 * Punkty (W-12.1): `POINT` tylko od klucza „seed”, zapasy z `STOCK_DELTA` (W-22.3).
 * Licznik przetrwania (W-33.1): najkrócej starczające na górze, punkty bez prognozy na końcu.
 */
export function pointList(log: Log, seedAuthors: ReadonlySet<string>): PointState[] {
  const h = (p: PointState) => p.forecast?.hours ?? Infinity;
  return points(log.events, { seedAuthors }).sort((a, b) => h(a) - h(b) || a.name.localeCompare(b.name, 'pl'));
}

const FORECAST_RES = { water: 'woda', food: 'żywność', fuel: 'paliwo' } as const;

/** „⏳ 10 h · kończy się paliwo”, „⏳ 2 d 4 h · kończy się woda”; bez zużycia: undefined. */
export function forecastText(p: PointState): string | undefined {
  const f = p.forecast;
  if (!f) return undefined;
  const t = f.hours >= 48 ? `${Math.floor(f.hours / 24)} d ${f.hours % 24} h` : `${f.hours} h`;
  return `⏳ ${t} · kończy się ${FORECAST_RES[f.resource]}`;
}

/** „⚡ prąd z agregatu: 10 h” (W-33.1). */
export function generatorText(p: PointState): string | undefined {
  return p.generator ? `⚡ prąd z agregatu: ${Math.floor(p.stock.fuel / DEFAULT_NORMS.fuelPerHour)} h` : undefined;
}

/** Wyniki symulatora A1 (`tools/sim/out/wyniki.json`, W-37.8). */
export type SimPoint = { t: number; p10: number; median: number; p90: number };
export type SimResult = {
  phones: number;
  runs: number;
  allReachedSec: { median: number; p90: number; max: number; failed: number };
  halfReachedSecMedian: number;
  framesMedian: number;
  kbMedian: number;
  duplicatesInBags: boolean;
  curvePct: SimPoint[];
};

/** Krzywe do wykresu: do `tMax` s (wszystkie serie dochodzą do 100% przed 60 s). */
export function simSeries(results: readonly SimResult[], tMax: number): (SimResult & { curve: SimPoint[] })[] {
  return [...results].sort((a, b) => a.phones - b.phones).map((r) => ({ ...r, curve: r.curvePct.filter((p) => p.t <= tMax) }));
}

const GATEWAYS = [
  ['lora', 'bramka LoRa'],
  ['sms', 'bramka SMS'],
  ['beacon', 'latarnia BLE'],
] as const;

/**
 * Pasek kanałów (INTERFEJS.md, pkt 9): „bramka LoRa: ostatni pakiet 2 min temu” z `receivedAt` i `via`
 * w dzienniku. Kanał bez żadnego zdarzenia nie jest pokazywany. Liczy się pierwsze przyjęcie zdarzenia
 * (duplikat przez inny kanał nie odświeża czasu).
 */
export function gatewayStatus(log: Log, now: number): string[] {
  const last = new Map<string, number>();
  for (const m of log.meta.values()) {
    const v = m.via;
    if (v && m.receivedAt > (last.get(v) ?? -Infinity)) last.set(v, m.receivedAt);
  }
  return GATEWAYS.filter(([v]) => last.has(v)).map(([v, label]) => `${label}: ostatni pakiet ${agoText(Math.max(0, now - last.get(v)!))}`);
}

export function teams(log: Log): { id8: string; name: string }[] {
  return log.events
    .filter((e) => e.type === 'TEAM')
    .sort((a, b) => a.ts - b.ts)
    .map((e) => ({ id8: shortIdHex(e.id), name: String(e.data.name) }));
}

export type TeamTask = { id: string; title: string; at: number };
export type TeamRow = { id8: string; name: string; tasks: TeamTask[] };

/**
 * Ekipy i ich dyspozycyjność: ekipa jest zajęta, gdy ma przydział (najnowsze `ASSIGN`) do otwartego
 * SOS albo incydentu z panelu „pilne”. Zamknięcie albo przydział innej ekipie ją zwalnia.
 * Wolne na górze (w kolejności z danych startowych), potem zajęte, najdłużej zajęte najpierw.
 */
export function teamBoard(teamList: readonly { id8: string; name: string }[], items: readonly UrgentItem[]): TeamRow[] {
  const rows = teamList.map((t) => ({
    ...t,
    tasks: items.filter((it) => it.assigned?.team === t.id8).map((it) => ({ id: it.id, title: it.title, at: it.assigned!.at })).sort((a, b) => a.at - b.at),
  }));
  const free = rows.filter((r) => r.tasks.length === 0);
  const busy = rows.filter((r) => r.tasks.length > 0).sort((a, b) => a.tasks[0]!.at - b.tasks[0]!.at);
  return [...free, ...busy];
}

/** „56 wolnych miejsc”, „pełne”, „brak miejsc (+4 ponad)”; undefined dla punktów bez pojemności. */
export function placesText(p: Pick<PointState, 'capacity' | 'people'>): string | undefined {
  if (p.capacity <= 0) return undefined;
  const free = p.capacity - p.people;
  if (free > 0) return `${free} ${plural(free, 'wolne miejsce', 'wolne miejsca', 'wolnych miejsc')}`;
  return free === 0 ? 'brak wolnych miejsc' : `brak miejsc (${-free} ponad pojemność)`;
}

const TYPE_LABEL: Partial<Record<string, string>> = {
  POINT: '📍 punkt',
  SOS: '🆘 SOS',
  HAZARD: '⚠️ zagrożenie',
  SURVEY: '📝 ankieta',
  LOCATION_UPDATE: '🛰️ nowa pozycja',
  CLOSE: '✔️ zamknięcie',
  NODE_ACK: '✓ potwierdzenie węzła',
  STOCK_DELTA: '📦 zmiana zapasu',
  POINT_STATUS: '🚦 status punktu',
  TEAM: '🚑 ekipa',
  ASSIGN: '🚑 przydział',
  TASK_STATUS: '🚑 status zadania',
  PROXIMITY_FIX: '📡 pozycja z bliskości',
};

const CLOSE_REASON: Record<string, string> = { safe: 'jestem bezpieczny', mistake: 'pomyłka', resolved: 'rozwiązane przez sztab' };
const DELTA_RES: Record<string, string> = { water: 'woda', food: 'żywność', fuel: 'paliwo', meds: 'leki', people: 'osoby' };

export type LogRow = { id: string; at: number; type: string; label: string; summary: string; author: string; channel: string };

/**
 * Dziennik węzła do podglądu: najnowsze przyjęte najpierw, najwyżej `limit` wierszy.
 * Dane już są w dashboardzie (pełny dziennik z /ws), więc podgląd nic nie kosztuje w transmisji.
 */
export function logRows(log: Log, own: { node?: string; seed?: ReadonlySet<string> } = {}, limit = 200): LogRow[] {
  const teamName = new Map(teams(log).map((t) => [t.id8, t.name]));
  const hex = (x: unknown) => (x instanceof Uint8Array ? [...x].map((b) => b.toString(16).padStart(2, '0')).join('') : '');
  const summary = (e: Event): string => {
    const d = e.data;
    switch (e.type) {
      case 'HAZARD':
        return CATEGORY[d.category as HazardCategory]?.label ?? String(d.category);
      case 'SOS':
        return [d.what ? (SOS_WHAT[String(d.what)] ?? String(d.what)) : '', d.battery !== undefined ? `bateria ${String(d.battery)}%` : '']
          .filter(Boolean)
          .join(' · ');
      case 'CLOSE':
        return CLOSE_REASON[String(d.reason)] ?? String(d.reason);
      case 'ASSIGN':
        return teamName.get(hex(d.team)) ?? 'ekipa';
      case 'STOCK_DELTA': {
        const n = Number(d.delta);
        return `${DELTA_RES[String(d.resource)] ?? String(d.resource)} ${n > 0 ? '+' : ''}${n}`;
      }
      case 'POINT_STATUS':
        return String(d.status);
      case 'NODE_ACK':
        return Array.isArray(d.ids) ? `${d.ids.length} ${plural(d.ids.length, 'zdarzenie', 'zdarzenia', 'zdarzeń')}` : '';
      case 'POINT':
      case 'TEAM':
        return String(d.name ?? '');
      case 'SURVEY':
        return d.injured ? 'ranni' : '';
      default:
        return '';
    }
  };
  return log.events
    .map((e) => {
      const m = log.meta.get(e.id);
      return {
        id: e.id,
        at: m?.receivedAt ?? e.ts,
        type: e.type,
        label: TYPE_LABEL[e.type] ?? e.type,
        summary: summary(e),
        author: e.author.slice(0, 8),
        channel:
          e.author === own.node ? 'utworzone przez węzeł' : own.seed?.has(e.author) ? 'dane startowe' : channelText(m?.via, m?.hops),
      };
    })
    .sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1))
    .slice(0, limit);
}

/** Wiersz z `GET /api/rejects` (server/src/node.ts, `rejectsJson`). */
export type RejectJson = { at: number; reason: string; label: string; detail: string | null; size: number };

type ServiceRule = { test: RegExp; group: string; label: string; icon: string; sub?: string };

/** Służba z nazwy ekipy (dane startowe: `TEAM {name}`). Kolejność reguł = kolejność grup w panelu. */
const SERVICES: ServiceRule[] = [
  { test: /^OSP\b/i, group: 'fire', label: 'Straż pożarna', icon: '🚒', sub: 'OSP' },
  { test: /^(PSP|JRG)\b/i, group: 'fire', label: 'Straż pożarna', icon: '🚒', sub: 'PSP' },
  { test: /ratownictw\w* medyczn|^(ZRM|PRM)\b|karetk|pogotowi/i, group: 'med', label: 'Ratownictwo medyczne', icon: '🚑' },
  { test: /^policj/i, group: 'police', label: 'Policja', icon: '🚓' },
  { test: /^(WOPR|GOPR|TOPR)\b/i, group: 'rescue', label: 'Ratownictwo wodne i górskie', icon: '🛟' },
];
const OTHER = { group: 'other', label: 'Inne', icon: '🚐' };

export type TeamSubgroup = { key: string; label?: string; rows: TeamRow[]; free: number };
export type TeamGroup = { key: string; label: string; icon: string; subgroups: TeamSubgroup[]; free: number; total: number };

/**
 * Ekipy zwinięte w służby: OSP i PSP pod „Straż pożarna” (z podgrupami), reszta bez podgrup.
 * Kolejność wierszy w podgrupie jak w `teamBoard` (wolne najpierw).
 */
export function teamGroups(board: readonly TeamRow[]): TeamGroup[] {
  const out = new Map<string, TeamGroup>();
  const order = [...new Set(SERVICES.map((r) => r.group)), OTHER.group];
  for (const row of board) {
    const r = SERVICES.find((x) => x.test.test(row.name));
    const g = r ?? OTHER;
    let group = out.get(g.group);
    if (!group) {
      group = { key: g.group, label: g.label, icon: g.icon, subgroups: [], free: 0, total: 0 };
      out.set(g.group, group);
    }
    const subKey = r?.sub ?? '';
    let sub = group.subgroups.find((s) => s.key === subKey);
    if (!sub) {
      sub = { key: subKey, ...(r?.sub ? { label: r.sub } : {}), rows: [], free: 0 };
      group.subgroups.push(sub);
    }
    sub.rows.push(row);
    const free = row.tasks.length === 0 ? 1 : 0;
    sub.free += free;
    group.free += free;
    group.total++;
  }
  for (const g of out.values()) {
    const rank = (k: string) => SERVICES.findIndex((r) => r.sub === k);
    g.subgroups.sort((a, b) => rank(a.key) - rank(b.key));
  }
  return [...out.values()].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
}
