// Wzorcowa sesja plotki (PROTOKOL_MESH.md, pkt 3, 4, 6) na kodzie z core/: ingest, MemoryBag, prioritize.
// Symulator używa jej, dopóki w app/src/mesh nie ma sesji A2. Potem wystarczy adapter do `SessionFactory`.
import { decode, encode } from 'cborg';
import { fromHex, ingest, shortIdHex, toHex, type BagEntry, type MemoryBag, type IngestResult } from '../../core/src/index.ts';

export const MAX_HOPS = 32;
export const MAX_HAVE = 500;

export type PhoneCtx = {
  bag: MemoryBag;
  trustedNodes: ReadonlySet<string>;
  self: string;
  now: () => number;
  /** Wywoływane po przyjęciu nowego zdarzenia (plotka gorliwa do pozostałych sąsiadów). */
  onAccepted: (entry: BagEntry, from: Session) => void;
  onIngest?: (r: IngestResult) => void;
};

export interface Session {
  onConnected(): void;
  onFrame(bytes: Uint8Array): Promise<void>;
  /** Nowe zdarzenie w torbie (własne albo od innego sąsiada): wyślij od razu, jeśli sąsiad go nie ma. */
  onLocalEvent(entry: BagEntry): void;
}

export type SessionFactory = (phone: PhoneCtx, send: (frame: Uint8Array) => void) => Session;

type Frame = { k: string; [x: string]: unknown };

export class ReferenceSession implements Session {
  private peerHas = new Set<string>(); // id8, które sąsiad ma (z have albo od nas)
  private readonly phone: PhoneCtx;
  private readonly sendRaw: (frame: Uint8Array) => void;

  constructor(phone: PhoneCtx, send: (frame: Uint8Array) => void) {
    this.phone = phone;
    this.sendRaw = send;
  }

  private send(f: Frame): void {
    this.sendRaw(encode(f));
  }

  private distributable(): BagEntry[] {
    return this.phone.bag.ordered(this.phone.now()).filter((e) => e.hops < MAX_HOPS);
  }

  onConnected(): void {
    const list = this.distributable();
    this.send({ k: 'hello', proto: 1, flags: 0, bag: list.length, snaps: [] });
    this.send({ k: 'have', ids: list.slice(0, MAX_HAVE).map((e) => hex8(e.id8)) });
  }

  async onFrame(bytes: Uint8Array): Promise<void> {
    const f = decode(bytes) as Frame;
    switch (f.k) {
      case 'have': {
        const ids = (f.ids as Uint8Array[]).map((x) => toHex(x));
        ids.forEach((x) => this.peerHas.add(x));
        const mine = new Set([...this.phone.bag.entries.values()].map((e) => e.id8));
        const want = ids.filter((x) => !mine.has(x) && !this.phone.bag.hasTombstone(x));
        if (want.length) this.send({ k: 'want', ids: want.map(hex8) });
        return;
      }
      case 'want': {
        const want = new Set((f.ids as Uint8Array[]).map((x) => toHex(x)));
        const items = this.distributable().filter((e) => want.has(e.id8));
        this.sendEvents(items);
        return;
      }
      case 'events': {
        for (const [raw, hops] of f.items as [Uint8Array, number][]) {
          const r = await ingest({ raw, via: 'mesh', hops, now: this.phone.now() }, this.phone.bag, {
            trustedNodes: this.phone.trustedNodes,
            self: this.phone.self,
          });
          this.phone.onIngest?.(r);
          if (r.status === 'accepted' || r.status === 'duplicate' || r.status === 'tombstone') {
            this.peerHas.add(shortIdHex(r.status === 'accepted' ? r.event.id : r.id));
          }
          if (r.status === 'accepted') this.phone.onAccepted(r.entry, this);
        }
        return;
      }
      default:
        return; // hello, snap, bye: w symulatorze bez znaczenia
    }
  }

  onLocalEvent(entry: BagEntry): void {
    if (this.peerHas.has(entry.id8) || entry.hops >= MAX_HOPS) return;
    this.sendEvents([entry]);
  }

  private sendEvents(items: BagEntry[]): void {
    if (!items.length) return;
    items.forEach((e) => this.peerHas.add(e.id8));
    this.send({ k: 'events', items: items.map((e) => [e.raw, e.hops + 1]) });
  }
}

const hex8 = (id8: string): Uint8Array => fromHex(id8);

export const referenceSession: SessionFactory = (phone, send) => new ReferenceSession(phone, send);
