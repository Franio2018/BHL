// Sesja plotki w TS (PROTOKOL_MESH.md, pkt 3, 4 i 6; W-J1.2). Niezależna od Nearby: dostaje funkcję
// „wyślij ramkę” i karmi się odebranymi ramkami. Od MVP to samo w Kotlinie (`GossipSession.kt`).
//
//   hello → have → want → events → snap, potem plotka gorliwa: nowe zdarzenie w torbie idzie od razu
//   do połączonego sąsiada, który go nie ogłosił w `have` i od którego go nie dostaliśmy.
//
// Migawka (W-J1.6): `hello.snaps` = [[node8, gen], …] mówi, jakie migawki ma sąsiad. Wysyłamy `snap`
// tylko wtedy, gdy mamy od danego węzła nowszą. Migawka jedzie jako `raw` bez ponownego kodowania.
import {
  decodeWire, fromHex, ingest, shortIdHex, toHex,
  type IngestOptions, type IngestResult, type SnapshotVerifyResult,
} from '@iskra/core';
import type { DexieBag } from './bag.ts';
import { MAX_HAVE, PROTO, chunkEvents, decodeFrame, encodeFrame, type Frame } from './frames.ts';

/** Czego sesja potrzebuje od torby. */
export interface GossipStore {
  /** Do rozsyłania teraz, w kolejności priorytetu (bez wstrzymanych i bez hops ≥ 32). */
  forMesh(now: number): Promise<{ id8: string; raw: Uint8Array; hops: number }[]>;
  /** W torbie albo w nagrobkach. */
  knows(id8: string): Promise<boolean>;
  byId8(id8: string): Promise<{ raw: Uint8Array; hops: number; holdUntil?: number } | undefined>;
  /** Jedna ścieżka przyjmowania (Ingest), `via: 'mesh'`. */
  accept(raw: Uint8Array, hops: number, now: number): Promise<IngestResult>;
  /** Najnowsze migawki, które mamy (po jednej od węzła). */
  snapshots(): Promise<{ node: string; gen: number; raw: Uint8Array }[]>;
  /** Migawka od sąsiada: weryfikacja (zaufany węzeł, podpis, nowsza `gen`) i zapis. */
  acceptSnapshot(raw: Uint8Array, now: number): Promise<SnapshotVerifyResult>;
}

/** Torba w Dexie + Ingest jako `GossipStore`. */
export function bagGossipStore(bag: DexieBag, opts: IngestOptions): GossipStore {
  return {
    forMesh: (now) => bag.forMesh(now),
    knows: (id8) => bag.knows(id8),
    byId8: (id8) => bag.byId8(id8),
    accept: (raw, hops, now) => ingest({ raw, via: 'mesh', hops, now }, bag, opts),
    snapshots: () => bag.snapshotGens(),
    acceptSnapshot: (raw, now) => bag.acceptSnapshot(raw, { trustedNodes: opts.trustedNodes, now }),
  };
}

export type SessionStats = {
  sentEvents: number;
  receivedEvents: number;
  accepted: number;
  rejected: number;
  sentSnaps: number;
  acceptedSnaps: number;
};

/** Krótki identyfikator węzła w `hello.snaps`: pierwsze 8 bajtów klucza publicznego (hex 16). */
const node8 = (nodeHex: string) => nodeHex.slice(0, 16).toLowerCase();

export type SessionOptions = {
  store: GossipStore;
  send: (frame: Uint8Array) => void | Promise<void>;
  now?: () => number;
  log?: (msg: string) => void;
  /** Wywoływane po przyjęciu nowego zdarzenia od sąsiada. */
  onAccepted?: (r: Extract<IngestResult, { status: 'accepted' }>) => void;
  onRejected?: (r: Extract<IngestResult, { status: 'rejected' }>) => void;
  onSent?: (n: number) => void;
};

export class GossipSession {
  /** Krótkie id, które sąsiad ma: ogłosił w `have`, przysłał albo dostał od nas. */
  private readonly peerHas = new Set<string>();
  /** Krótkie id, które ogłosiliśmy w `have` (na te sąsiad odpowiada `want`). */
  private readonly offered = new Set<string>();
  /** Sąsiad przysłał `have`: od teraz działa plotka gorliwa. */
  private ready = false;
  private closed = false;
  private chain: Promise<void> = Promise.resolve();
  /** Najnowsza `gen` migawki od węzła (node8 hex), którą sąsiad ma: z `hello`, od nas albo od niego. */
  private readonly peerSnaps = new Map<string, number>();
  readonly stats: SessionStats = { sentEvents: 0, receivedEvents: 0, accepted: 0, rejected: 0, sentSnaps: 0, acceptedSnaps: 0 };
  peerBag = 0;

  private readonly o: SessionOptions;

  constructor(o: SessionOptions) {
    this.o = o;
  }

  private now(): number {
    return (this.o.now ?? Date.now)();
  }
  private log(m: string): void {
    this.o.log?.(m);
  }

  /** Ramki przetwarzamy po kolei (torba jest asynchroniczna). */
  private enqueue(fn: () => Promise<void>): Promise<void> {
    const next = this.chain.then(() => (this.closed ? undefined : fn())).catch((e) => this.log(`błąd sesji: ${(e as Error).message}`));
    this.chain = next;
    return next;
  }

  private async sendFrame(f: Frame): Promise<void> {
    await this.o.send(encodeFrame(f));
  }

  /** Po połączeniu: `hello` i `have`. */
  start(): Promise<void> {
    return this.enqueue(async () => {
      const list = await this.o.store.forMesh(this.now());
      const snaps = (await this.o.store.snapshots()).map((s): [Uint8Array, number] => [fromHex(node8(s.node)), s.gen]);
      await this.sendFrame({ k: 'hello', proto: PROTO, flags: 0, bag: list.length, snaps });
      const ids = list.slice(0, MAX_HAVE).map((e) => e.id8);
      for (const id of ids) this.offered.add(id);
      await this.sendFrame({ k: 'have', ids: ids.map((h) => fromHex(h)) });
    });
  }

  onFrame(bytes: Uint8Array): Promise<void> {
    return this.enqueue(async () => {
      let f: Frame;
      try {
        f = decodeFrame(bytes);
      } catch (e) {
        this.log(`zła ramka: ${(e as Error).message}`);
        return;
      }
      switch (f.k) {
        case 'hello':
          this.peerBag = f.bag;
          for (const it of f.snaps)
            if (Array.isArray(it) && it[0] instanceof Uint8Array && it[0].length === 8 && Number.isSafeInteger(it[1]))
              this.notePeerSnap(toHex(it[0]), it[1]);
          return;
        case 'have': {
          const want: Uint8Array[] = [];
          for (const b of f.ids) {
            const id8 = toHex(b);
            this.peerHas.add(id8);
            if (!(await this.o.store.knows(id8))) want.push(b);
          }
          if (want.length) await this.sendFrame({ k: 'want', ids: want });
          this.ready = true;
          await this.pushNow();
          return;
        }
        case 'want': {
          const now = this.now();
          const items: [Uint8Array, number][] = [];
          for (const b of f.ids) {
            const id8 = toHex(b);
            const e = await this.o.store.byId8(id8);
            // wstrzymane przez „Cofnij” nie wychodzą z telefonu (W-05.2)
            if (!e || (e.holdUntil !== undefined && e.holdUntil > now)) continue;
            items.push([e.raw, e.hops + 1]);
            this.peerHas.add(id8);
          }
          await this.sendEvents(items);
          return;
        }
        case 'events':
          for (const [raw, hops] of f.items) {
            this.stats.receivedEvents++;
            try {
              this.peerHas.add(shortIdHex(decodeWire(raw).id));
            } catch {
              /* zły Wire: Ingest i tak go odrzuci */
            }
            const r = await this.o.store.accept(raw, hops, this.now());
            if (r.status === 'accepted') {
              this.stats.accepted++;
              this.o.onAccepted?.(r);
            } else if (r.status === 'rejected') {
              this.stats.rejected++;
              this.o.onRejected?.(r);
              this.log(`odrzucone od sąsiada: ${r.reason}`);
            }
          }
          return;
        case 'snap': {
          const r = await this.o.store.acceptSnapshot(f.raw, this.now());
          if (r.ok) {
            this.stats.acceptedSnaps++;
            this.notePeerSnap(node8(r.snapshot.node), r.snapshot.gen);
            this.log(`przyjęto migawkę węzła ${node8(r.snapshot.node)}, gen ${r.snapshot.gen}`);
          } else if (r.reason !== 'stale') this.log(`odrzucona migawka od sąsiada: ${r.reason}`);
          return;
        }
        case 'bye':
          return;
      }
    });
  }

  /** Plotka gorliwa: wyślij sąsiadowi nowe zdarzenia z torby (PROTOKOL_MESH.md, pkt 6). */
  push(): Promise<void> {
    return this.enqueue(() => this.pushNow());
  }

  private async pushNow(): Promise<void> {
    if (!this.ready) return;
    const items: [Uint8Array, number][] = [];
    for (const e of await this.o.store.forMesh(this.now())) {
      if (this.peerHas.has(e.id8) || this.offered.has(e.id8)) continue;
      this.peerHas.add(e.id8);
      items.push([e.raw, e.hops + 1]);
    }
    await this.sendEvents(items);
    await this.sendSnaps();
  }

  /** `snap` dla każdego węzła, od którego mamy nowszą migawkę niż sąsiad (po zdarzeniach). */
  private async sendSnaps(): Promise<void> {
    for (const s of await this.o.store.snapshots()) {
      const k = node8(s.node);
      const peer = this.peerSnaps.get(k);
      if (peer !== undefined && peer >= s.gen) continue;
      this.peerSnaps.set(k, s.gen);
      await this.sendFrame({ k: 'snap', raw: s.raw });
      this.stats.sentSnaps++;
    }
  }

  private notePeerSnap(k: string, gen: number): void {
    const cur = this.peerSnaps.get(k);
    if (cur === undefined || gen > cur) this.peerSnaps.set(k, gen);
  }

  private async sendEvents(items: [Uint8Array, number][]): Promise<void> {
    for (const chunk of chunkEvents(items)) {
      await this.sendFrame({ k: 'events', items: chunk });
      this.stats.sentEvents += chunk.length;
      this.o.onSent?.(chunk.length);
    }
  }

  /** Czy sąsiad ma (albo dostał od nas) zdarzenie o tym krótkim id. */
  peerKnows(id8: string): boolean {
    return this.peerHas.has(id8);
  }

  close(): void {
    this.closed = true;
  }

  /** Czeka, aż przetworzy wszystko, co ma w kolejce (testy). */
  idle(): Promise<void> {
    return this.chain;
  }
}
