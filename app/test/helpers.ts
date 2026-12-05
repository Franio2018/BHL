// Pomocnicze do testów: torby w fake-indexeddb, zegar, sieć sesji plotki w pamięci.
import { createEvent, generateKeyPair, hazardData, ingest, sosData, toHex, toPos, type IngestOptions, type KeyPair } from '@iskra/core';
import { DexieBag, IskraDb } from '../src/mesh/bag.ts';
import { GossipSession, bagGossipStore } from '../src/mesh/gossip.ts';

let dbSeq = 0;
export const uniqueDb = (p = 't') => `${p}-${Date.now()}-${++dbSeq}`;

export const T0 = 1_765_000_000_000;
export function clock(start = T0) {
  const c = { t: start, now: () => c.t, advance: (ms: number) => (c.t += ms) };
  return c;
}

export type Phone = { name: string; key: KeyPair; self: string; bag: DexieBag; opts: IngestOptions };

export async function phone(name: string, trusted: Iterable<string> = []): Promise<Phone> {
  const db = new IskraDb(uniqueDb(name));
  await db.open();
  const key = generateKeyPair();
  const self = toHex(key.publicKey);
  return { name, key, self, bag: new DexieBag(db), opts: { trustedNodes: new Set(trusted), self, mode: 'phone' } };
}

const POS = toPos(52.2297, 21.0122, 12, T0 - 60_000);

/** Własne zdarzenie zapisane w torbie telefonu (bez okna „Cofnij”, chyba że `holdUntil`). */
export async function own(p: Phone, now: number, kind: 'SOS' | 'HAZARD' = 'HAZARD', holdUntil?: number) {
  const ev = createEvent({
    secretKey: p.key.secretKey,
    type: kind,
    ts: now,
    data: kind === 'SOS' ? sosData({ pos: POS }) : hazardData({ category: 'accident', pos: POS }),
  });
  const store = holdUntil ? p.bag.withHold(holdUntil) : p.bag;
  const r = await ingest({ raw: ev.raw, via: 'self', hops: 0, now }, store, p.opts);
  if (r.status !== 'accepted') throw new Error(r.status);
  return ev;
}

/** Sieć w pamięci: pary połączonych sesji, ramki dostarczane asynchronicznie. */
export class MemNet {
  private inflight = new Set<Promise<void>>();
  readonly links: { a: Phone; b: Phone; sa: GossipSession; sb: GossipSession }[] = [];
  frames = 0;

  private readonly now: () => number;

  constructor(now: () => number) {
    this.now = now;
  }

  private deliver(to: () => GossipSession | undefined, bytes: Uint8Array): void {
    this.frames++;
    const p: Promise<void> = Promise.resolve()
      .then(() => to()?.onFrame(bytes))
      .finally(() => this.inflight.delete(p));
    this.inflight.add(p);
  }

  connect(a: Phone, b: Phone) {
    let sa: GossipSession | undefined;
    let sb: GossipSession | undefined;
    sa = new GossipSession({ store: bagGossipStore(a.bag, a.opts), send: (f) => this.deliver(() => sb, f), now: this.now });
    sb = new GossipSession({ store: bagGossipStore(b.bag, b.opts), send: (f) => this.deliver(() => sa, f), now: this.now });
    const link = { a, b, sa, sb };
    this.links.push(link);
    void sa.start();
    void sb.start();
    return link;
  }

  /** Plotka gorliwa po zmianie torby (to robi `Mesh` na `bag.onChange`). */
  pushAll(): void {
    for (const l of this.links) {
      void l.sa.push();
      void l.sb.push();
    }
  }

  /** Czeka, aż nic nie leci i wszystkie sesje skończyły kolejki. */
  async settle(): Promise<void> {
    for (let i = 0; i < 1000; i++) {
      await Promise.all(this.links.flatMap((l) => [l.sa.idle(), l.sb.idle()]));
      if (this.inflight.size === 0) {
        await new Promise((r) => setTimeout(r, 0));
        if (this.inflight.size === 0) return;
      } else await Promise.all([...this.inflight]);
    }
    throw new Error('sieć się nie uspokoiła');
  }
}

/** Uruchamia plotkę gorliwą przy każdej zmianie torby, jak `Mesh`. */
export function autoPush(net: MemNet, phones: Phone[]): void {
  for (const p of phones) p.bag.onChange(() => queueMicrotask(() => net.pushAll()));
}
