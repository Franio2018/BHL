// Symulator rozchodzenia się zgłoszenia w pokoju pełnym telefonów (PROTOKOL_MESH.md, pkt 5, 11; W-37.8).
// Zdarzenia dyskretne, czas w ms, deterministyczny dla danego `seed`. Telefony używają kodu z core/
// (podpis, ingest, torba) i sesji plotki (`SessionFactory`; domyślnie wzorcowa z session.ts).
import {
  MemoryBag, createEvent, hazardData, ingest, toHex, keyPairFromSecret,
  type BagEntry, type IngestResult,
} from '../../core/src/index.ts';
import { referenceSession, type Session, type SessionFactory } from './session.ts';

export type SimParams = {
  phones: number; // razem ze świadkiem
  maxLinks: number; // połączeń naraz (PROTOKOL_MESH.md, pkt 4)
  idleCloseMs: number; // rozłączenie po ciszy
  cooldownMs: number; // przerwa przed ponowną sesją z tym samym telefonem (bez zmiany torby)
  standbyScanMs: number; // czuwanie: szukanie przez …
  standbyPeriodMs: number; // … co …
  activeMs: number; // tryb aktywny po nowym zdarzeniu
  discoverPerSec: number; // szansa na sekundę, że szukający zauważy ogłaszający telefon
  connectMinMs: number; // zestawienie połączenia Nearby
  connectMaxMs: number;
  connectFail: number; // odsetek nieudanych połączeń
  frameBaseMs: number; // opóźnienie ramki
  bytesPerSec: number; // przepustowość łącza
  horizonMs: number; // koniec symulacji
};

/** Wartości startowe z PROTOKOL_MESH.md, pkt 4–5. Czasy łączenia do potwierdzenia pomiarem (S-2). */
export const DEFAULT_PARAMS: SimParams = {
  phones: 30,
  maxLinks: 4,
  idleCloseMs: 15_000,
  cooldownMs: 60_000,
  standbyScanMs: 10_000,
  standbyPeriodMs: 60_000,
  activeMs: 10 * 60_000,
  discoverPerSec: 0.5,
  connectMinMs: 2_000,
  connectMaxMs: 8_000,
  connectFail: 0.1,
  frameBaseMs: 80,
  bytesPerSec: 20_000,
  horizonMs: 10 * 60_000,
};

export type SimResult = {
  params: SimParams;
  seed: number;
  /** Czas (ms) dotarcia zgłoszenia do każdego telefonu; null = nie dotarło. Indeks 0 = świadek. */
  reachedAt: (number | null)[];
  allReachedMs: number | null;
  connections: number;
  frames: number;
  bytes: number;
  /** Ile razy telefon dostał zdarzenie, które już miał (zbędne przesłanie; torba trzyma je raz). */
  redundant: number;
  /** Czy którakolwiek torba ma to samo `id` więcej niż raz (musi być false). */
  duplicatesInBags: boolean;
};

/** Mulberry32: mały deterministyczny PRNG. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Link = { a: number; b: number; sa: Session; sb: Session; lastActivity: number; open: boolean };

type Phone = {
  i: number;
  bag: MemoryBag;
  self: string;
  sessionId: number;
  scanPhase: number;
  activeUntil: number;
  links: Map<number, Link>;
  pending: Set<number>;
  lastSession: Map<number, { at: number; myVer: number; peerVer: number }>;
  ver: number; // licznik zmian torby (zamiast skrótu torby z endpointInfo)
};

class Queue {
  private items: { t: number; seq: number; fn: () => void | Promise<void> }[] = [];
  private seq = 0;
  push(t: number, fn: () => void | Promise<void>) {
    const it = { t, seq: this.seq++, fn };
    let lo = 0;
    let hi = this.items.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const m = this.items[mid]!;
      if (m.t < t || (m.t === t && m.seq < it.seq)) lo = mid + 1;
      else hi = mid;
    }
    this.items.splice(lo, 0, it);
  }
  pop() {
    return this.items.shift();
  }
  get size() {
    return this.items.length;
  }
}

export async function simulate(o: { params?: Partial<SimParams>; seed?: number; session?: SessionFactory } = {}): Promise<SimResult> {
  const p: SimParams = { ...DEFAULT_PARAMS, ...o.params };
  const seed = o.seed ?? 1;
  const rand = rng(seed);
  const sessionFactory = o.session ?? referenceSession;
  const q = new Queue();
  let now = 0;
  const trustedNodes = new Set<string>();
  const stats = { connections: 0, frames: 0, bytes: 0, redundant: 0 };
  const reachedAt: (number | null)[] = Array(p.phones).fill(null);

  // Klucze z PRNG, żeby wynik był powtarzalny.
  const keyFor = () => keyPairFromSecret(Uint8Array.from({ length: 32 }, () => Math.floor(rand() * 256)));
  const phones: Phone[] = Array.from({ length: p.phones }, (_, i) => ({
    i,
    bag: new MemoryBag(),
    self: '',
    sessionId: Math.floor(rand() * 2 ** 32),
    scanPhase: Math.floor(rand() * p.standbyPeriodMs),
    activeUntil: 0,
    links: new Map(),
    pending: new Set(),
    lastSession: new Map(),
    ver: 0,
  }));
  const keys = phones.map(() => keyFor());
  phones.forEach((ph, i) => (ph.self = toHex(keys[i]!.publicKey)));

  const T0 = 1_796_428_800_000; // zegar ścienny symulacji: now + T0
  const wall = () => T0 + now;

  const isScanning = (ph: Phone) =>
    ph.activeUntil > now || (now + ph.scanPhase) % p.standbyPeriodMs < p.standbyScanMs;
  const busy = (ph: Phone) => ph.links.size + ph.pending.size >= p.maxLinks;

  let targetId = '';
  const markReached = (ph: Phone, entry: BagEntry) => {
    ph.ver++;
    if (!entry.trusted) ph.activeUntil = Math.max(ph.activeUntil, now + p.activeMs);
    if (entry.id === targetId && reachedAt[ph.i] === null) reachedAt[ph.i] = now;
  };

  const ctxFor = (ph: Phone) => ({
    bag: ph.bag,
    trustedNodes,
    self: ph.self,
    now: wall,
    onAccepted: (entry: BagEntry, from: Session) => {
      markReached(ph, entry);
      // plotka gorliwa: do pozostałych otwartych połączeń
      for (const l of ph.links.values()) {
        const mine = l.a === ph.i ? l.sa : l.sb;
        if (mine !== from && l.open) mine.onLocalEvent(entry);
      }
    },
    onIngest: (r: IngestResult) => {
      if (r.status === 'duplicate' || r.status === 'tombstone') stats.redundant++;
    },
  });

  const deliver = (link: Link, to: number, frame: Uint8Array) => {
    stats.frames++;
    stats.bytes += frame.length;
    const delay = p.frameBaseMs + (frame.length / p.bytesPerSec) * 1000;
    q.push(now + delay, async () => {
      if (!link.open) return;
      link.lastActivity = now;
      await (to === link.a ? link.sa : link.sb).onFrame(frame);
    });
  };

  const close = (link: Link) => {
    if (!link.open) return;
    link.open = false;
    const A = phones[link.a]!;
    const B = phones[link.b]!;
    A.links.delete(link.b);
    B.links.delete(link.a);
    A.lastSession.set(link.b, { at: now, myVer: A.ver, peerVer: B.ver });
    B.lastSession.set(link.a, { at: now, myVer: B.ver, peerVer: A.ver });
  };

  const connect = (A: Phone, B: Phone) => {
    A.pending.add(B.i);
    B.pending.add(A.i);
    const delay = p.connectMinMs + rand() * (p.connectMaxMs - p.connectMinMs);
    const fail = rand() < p.connectFail;
    q.push(now + delay, () => {
      A.pending.delete(B.i);
      B.pending.delete(A.i);
      if (fail || A.links.has(B.i)) return;
      stats.connections++;
      const link: Link = { a: A.i, b: B.i, sa: undefined as never, sb: undefined as never, lastActivity: now, open: true };
      link.sa = sessionFactory(ctxFor(A), (f) => deliver(link, B.i, f));
      link.sb = sessionFactory(ctxFor(B), (f) => deliver(link, A.i, f));
      A.links.set(B.i, link);
      B.links.set(A.i, link);
      link.sa.onConnected();
      link.sb.onConnected();
    });
  };

  const inCooldown = (A: Phone, B: Phone) => {
    const s = A.lastSession.get(B.i);
    return !!s && now - s.at < p.cooldownMs && s.myVer === A.ver && s.peerVer === B.ver;
  };

  // Co sekundę: odkrywanie i zamykanie cichych połączeń.
  const tick = () => {
    for (const ph of phones)
      for (const l of [...ph.links.values()]) if (l.open && now - l.lastActivity >= p.idleCloseMs) close(l);
    const order = phones.map((ph) => ph.i).sort(() => rand() - 0.5);
    for (const i of order) {
      const A = phones[i]!;
      if (!isScanning(A) || busy(A)) continue;
      for (const B of phones) {
        if (B === A || busy(A) || busy(B) || A.links.has(B.i) || A.pending.has(B.i)) continue;
        if (A.ver === B.ver && A.bag.entries.size === B.bag.entries.size && sameBag(A, B)) continue; // równe skróty torby: mijają się
        if (inCooldown(A, B)) continue;
        // jeśli obaj szukają, inicjuje mniejszy identyfikator sesji
        if (isScanning(B) && B.sessionId < A.sessionId) continue;
        if (rand() < p.discoverPerSec) connect(A, B);
      }
    }
    if (now + 1000 <= p.horizonMs && reachedAt.some((x) => x === null)) q.push(now + 1000, tick);
  };

  // t = 0: świadek wchodzi z nowym zgłoszeniem.
  const witness = phones[0]!;
  const report = createEvent({ secretKey: keys[0]!.secretKey, type: 'HAZARD', ts: wall(), data: hazardData({ category: 'fire' }) });
  targetId = report.id;
  const r = await ingest({ raw: report.raw, via: 'self', now: wall() }, witness.bag, { trustedNodes, self: witness.self });
  if (r.status !== 'accepted') throw new Error('zgłoszenie świadka nieprzyjęte');
  markReached(witness, r.entry);
  q.push(0, tick);

  while (q.size) {
    const it = q.pop()!;
    if (it.t > p.horizonMs) break;
    now = it.t;
    await it.fn();
  }

  const duplicatesInBags = phones.some((ph) => new Set([...ph.bag.entries.values()].map((e) => e.id)).size !== ph.bag.entries.size);
  const all = reachedAt.every((x) => x !== null);
  return {
    params: p,
    seed,
    reachedAt,
    allReachedMs: all ? Math.max(...(reachedAt as number[])) : null,
    connections: stats.connections,
    frames: stats.frames,
    bytes: stats.bytes,
    redundant: stats.redundant,
    duplicatesInBags,
  };
}

function sameBag(A: Phone, B: Phone): boolean {
  for (const id of A.bag.entries.keys()) if (!B.bag.entries.has(id)) return false;
  return true;
}

/** Krzywa: ile telefonów ma zgłoszenie w kolejnych sekundach. */
export function curve(r: SimResult, stepMs = 1000): number[] {
  const out: number[] = [];
  for (let t = 0; t <= r.params.horizonMs; t += stepMs) out.push(r.reachedAt.filter((x) => x !== null && x <= t).length);
  return out;
}
