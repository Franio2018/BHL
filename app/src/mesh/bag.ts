// Torba telefonu w IndexedDB (Dexie). Implementuje `IngestStore` z `@iskra/core` i zachowuje się
// jak wzorcowa `MemoryBag` (test: testvectors/ack.json). MODEL_DANYCH.md, pkt 4 i 6.
// Zasady: zbiór po `id` (W-22.1), zapis przed pokazaniem sukcesu (W-05.3), `holdUntil` dla
// „Cofnij (5)” (W-05.2, W-06.3), przechowujemy i wysyłamy `raw` bez ponownego kodowania (W-20.1).
import Dexie, { type Table } from 'dexie';
import {
  BAG_MAX_BYTES, BAG_MAX_EVENTS, TOMBSTONE_MS, decodeSnapshot, decodeWire, prioritize, toHex, verifySnapshot,
  type BagEntry, type Event, type IngestStore, type PrioClass, type SignedSnapshot, type SnapshotVerifyResult,
} from '@iskra/core';

/** Wpis w IndexedDB: `BagEntry` bez widoku `event` (odtwarzamy go z `raw`). */
export type StoredEntry = Omit<BagEntry, 'event'>;

/** Najnowsza migawka od zaufanego węzła (MODEL_DANYCH.md, pkt 5): jedna na węzeł, po `gen`. */
export type StoredSnapshot = { node: string; gen: number; raw: Uint8Array; receivedAt: number };

export class IskraDb extends Dexie {
  events!: Table<StoredEntry, string>;
  tombstones!: Table<{ id8: string; until: number }, string>;
  meta!: Table<{ key: string; value: unknown }, string>;
  snapshots!: Table<StoredSnapshot, string>;

  constructor(name = 'iskra') {
    super(name);
    this.version(1).stores({
      events: 'id, id8, author, receivedAt, type, ref',
      tombstones: 'id8, until',
      meta: 'key',
    });
    // DEMO-R (W-J1.6): migawki węzłów niesione przez mesh
    this.version(2).stores({ snapshots: 'node' });
  }
}

/** Zdarzeń z tyloma przeskokami nie rozsyłamy dalej (PROTOKOL_MESH.md, pkt 4). */
export const MAX_FORWARD_HOPS = 32;

type Listener = () => void;

const toEntry = (s: StoredEntry): BagEntry => ({ ...s, event: decodeWire(s.raw) });
const toStored = (e: BagEntry): StoredEntry => {
  const { event: _event, ...rest } = e;
  return rest;
};

export class DexieBag implements IngestStore {
  private listeners = new Set<Listener>();
  private readonly maxEvents: number;
  private readonly maxBytes: number;

  constructor(readonly db: IskraDb, o: { maxEvents?: number; maxBytes?: number } = {}) {
    this.maxEvents = o.maxEvents ?? BAG_MAX_EVENTS;
    this.maxBytes = o.maxBytes ?? BAG_MAX_BYTES;
  }

  // ── powiadomienia (UI, plotka gorliwa) ─────────────────────────────────────
  onChange(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private changed(): void {
    for (const fn of this.listeners) fn();
  }

  // ── IngestStore ────────────────────────────────────────────────────────────
  async hasTombstone(id8: string): Promise<boolean> {
    return (await this.db.tombstones.get(id8)) !== undefined;
  }
  async get(id: string): Promise<BagEntry | undefined> {
    const s = await this.db.events.get(id);
    return s && toEntry(s);
  }
  async updateHops(id: string, hops: number): Promise<void> {
    await this.db.transaction('rw', this.db.events, async () => {
      const s = await this.db.events.get(id);
      if (s && hops < s.hops) await this.db.events.update(id, { hops });
    });
  }
  async countRecent(author: string, since: number): Promise<{ total: number; sos: number }> {
    let total = 0;
    let sos = 0;
    await this.db.events.where('author').equals(author).each((e) => {
      if (e.receivedAt >= since) {
        total++;
        if (e.type === 'SOS') sos++;
      }
    });
    return { total, sos };
  }
  async hasInjuredSurveyFor(id: string): Promise<boolean> {
    const list = await this.db.events.where('ref').equals(id).toArray();
    return list.some((s) => s.type === 'SURVEY' && decodeWire(s.raw).data.injured === true);
  }
  async setPrio(id: string, prio: PrioClass): Promise<void> {
    await this.db.events.update(id, { prio });
  }
  async put(entry: BagEntry): Promise<void> {
    await this.db.transaction('rw', this.db.events, async () => {
      await this.db.events.put(toStored(entry));
      await this.evict();
    });
    this.changed();
  }

  /**
   * `NODE_ACK` (albo `acked` z migawki): własne dostają `deliveredAt`, cudze znikają z torby (W-20.2).
   * Nagrobek 48 h dostaje każde potwierdzone krótkie id, także zdarzenia, którego ten telefon jeszcze
   * nie miał: potwierdzenie przyszło przez mesh przed samym zgłoszeniem, a zgłoszenie dotrze później
   * od telefonu, który potwierdzenia nie widział (T-ACK: przez 48 h nikt go ponownie nie przyjmuje).
   * Bez nagrobka zostają własne i zdarzenia zaufanych węzłów (MODEL_DANYCH.md, pkt 4, reguła 5).
   */
  async applyNodeAck(ids8: string[], _ack: Event | undefined, now: number): Promise<void> {
    await this.db.transaction('rw', this.db.events, this.db.tombstones, async () => {
      for (const id8 of ids8) {
        const found = await this.db.events.where('id8').equals(id8).toArray();
        if (found.some((s) => s.own || s.trusted)) {
          for (const s of found)
            if (s.own && !s.trusted && s.deliveredAt === undefined) await this.db.events.update(s.id, { deliveredAt: now });
          continue;
        }
        for (const s of found) await this.db.events.delete(s.id);
        await this.db.tombstones.put({ id8, until: now + TOMBSTONE_MS });
      }
    });
    this.changed();
  }

  // ── migawki (W-J1.6) ───────────────────────────────────────────────────────
  /**
   * Podpisana migawka z węzła albo od sąsiada: zaufany węzeł, podpis, tylko nowsza `gen` niż ta, którą
   * już mamy od tego węzła (jak `MemoryBag.acceptSnapshot`). `acked` czyści torbę jak `NODE_ACK`.
   */
  async acceptSnapshot(raw: Uint8Array, o: { trustedNodes: ReadonlySet<string>; now: number }): Promise<SnapshotVerifyResult> {
    let node: string | undefined;
    try {
      node = decodeSnapshot(raw).node;
    } catch {
      /* verifySnapshot poda powód */
    }
    const current = node ? await this.db.snapshots.get(node) : undefined;
    const r = verifySnapshot(raw, { ...o, currentGen: current?.gen });
    if (!r.ok) return r;
    const s = r.snapshot;
    const ok = await this.db.transaction('rw', this.db.snapshots, async () => {
      const cur = await this.db.snapshots.get(s.node);
      if (cur && cur.gen >= s.gen) return false;
      await this.db.snapshots.put({ node: s.node, gen: s.gen, raw, receivedAt: o.now });
      return true;
    });
    if (!ok) return { ok: false, reason: 'stale' };
    if (s.acked?.length) await this.applyNodeAck(s.acked.map((x) => toHex(x)), undefined, o.now);
    else this.changed();
    return r;
  }

  /** Najnowsze migawki (po jednej od węzła), zdekodowane; najnowsza `gen` pierwsza. */
  async snapshots(): Promise<(SignedSnapshot & { receivedAt: number })[]> {
    const list = await this.db.snapshots.toArray();
    return list
      .map((x) => {
        const { sig: _sig, body: _body, ...s } = decodeSnapshot(x.raw);
        return { ...s, receivedAt: x.receivedAt };
      })
      .sort((a, b) => b.gen - a.gen);
  }

  /** Do ramki `hello` i do decyzji, co wysłać sąsiadowi: węzeł → (gen, raw). */
  async snapshotGens(): Promise<StoredSnapshot[]> {
    return this.db.snapshots.toArray();
  }

  /** Limity torby: najpierw cudze o najniższym priorytecie, potem najstarsze. SOS i własne zostają. */
  private async evict(): Promise<void> {
    const all = await this.db.events.toArray();
    let count = all.length;
    let bytes = all.reduce((n, e) => n + e.raw.length, 0);
    if (count <= this.maxEvents && bytes <= this.maxBytes) return;
    const victims = all
      .filter((e) => !e.own && e.type !== 'SOS')
      .sort((a, b) => b.prio - a.prio || a.ts - b.ts || (a.id < b.id ? -1 : 1));
    for (const v of victims) {
      if (count <= this.maxEvents && bytes <= this.maxBytes) break;
      await this.db.events.delete(v.id);
      count--;
      bytes -= v.raw.length;
    }
  }

  // ── torba dla UI i łączy ───────────────────────────────────────────────────
  /** Wszystkie wpisy (także wstrzymane przez „Cofnij”), w kolejności wysyłki. */
  async all(): Promise<BagEntry[]> {
    const list = (await this.db.events.toArray()).map(toEntry);
    const byId = new Map(list.map((e) => [e.id, e]));
    return prioritize(list.map((e) => e.event)).map((ev) => byId.get(ev.id)!);
  }

  /** Do rozsyłania teraz: bez wstrzymanych (`holdUntil`), w kolejności `prioritize`. */
  async ordered(now: number): Promise<BagEntry[]> {
    return (await this.all()).filter((e) => e.holdUntil === undefined || e.holdUntil <= now);
  }

  /** Do plotki: jak `ordered`, bez zdarzeń po ≥ 32 przeskokach. */
  async forMesh(now: number): Promise<BagEntry[]> {
    return (await this.ordered(now)).filter((e) => e.hops < MAX_FORWARD_HOPS);
  }

  /** Co oddać węzłowi: bez zdarzeń zaufanych węzłów (MODEL_DANYCH.md, pkt 4, reguła 1). */
  async forNode(now: number): Promise<BagEntry[]> {
    return (await this.ordered(now)).filter((e) => !e.trusted);
  }

  /** Czy znamy zdarzenie o tym krótkim id (w torbie albo w nagrobkach). */
  async knows(id8: string): Promise<boolean> {
    if (await this.hasTombstone(id8)) return true;
    return (await this.db.events.where('id8').equals(id8).count()) > 0;
  }

  async byId8(id8: string): Promise<BagEntry | undefined> {
    const s = await this.db.events.where('id8').equals(id8).first();
    return s && toEntry(s);
  }

  /** Najbliższy koniec okna „Cofnij” po `now` (żeby wtedy obudzić plotkę). */
  async nextHoldEnd(now: number): Promise<number | undefined> {
    let next: number | undefined;
    await this.db.events.each((e) => {
      if (e.holdUntil !== undefined && e.holdUntil > now && (next === undefined || e.holdUntil < next)) next = e.holdUntil;
    });
    return next;
  }

  /** „Cofnij”: usuwa własne zdarzenie, póki trwa `holdUntil`. Po czasie zwraca `false`. */
  async undo(id: string, now: number): Promise<boolean> {
    const ok = await this.db.transaction('rw', this.db.events, async () => {
      const s = await this.db.events.get(id);
      if (!s || !s.own || s.holdUntil === undefined || s.holdUntil <= now) return false;
      await this.db.events.delete(id);
      return true;
    });
    if (ok) this.changed();
    return ok;
  }

  /** Usuwa przeterminowane wpisy i nagrobki. */
  async expire(now: number): Promise<void> {
    let n = 0;
    await this.db.transaction('rw', this.db.events, this.db.tombstones, async () => {
      for (const s of await this.db.events.toArray())
        if (!s.own && s.expiresAt !== null && s.expiresAt <= now) {
          await this.db.events.delete(s.id);
          n++;
        }
      await this.db.tombstones.where('until').belowOrEqual(now).delete();
    });
    if (n) this.changed();
  }

  async tombstoneIds(): Promise<string[]> {
    return (await this.db.tombstones.toCollection().primaryKeys()).sort();
  }

  /**
   * Widok `IngestStore`, który zapisuje własne zdarzenie od razu z `holdUntil`
   * (jeden zapis, więc plotka nie zobaczy go przed ustawieniem okna „Cofnij”).
   */
  withHold(holdUntil: number): IngestStore {
    return {
      hasTombstone: (k) => this.hasTombstone(k),
      get: (id) => this.get(id),
      updateHops: (id, h) => this.updateHops(id, h),
      countRecent: (a, s) => this.countRecent(a, s),
      put: (e) => this.put({ ...e, holdUntil }),
      hasInjuredSurveyFor: (id) => this.hasInjuredSurveyFor(id),
      setPrio: (id, p) => this.setPrio(id, p),
      applyNodeAck: (ids, ack, now) => this.applyNodeAck(ids, ack, now),
    };
  }
}
