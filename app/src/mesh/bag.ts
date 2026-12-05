// Torba telefonu w IndexedDB (Dexie). Implementuje `IngestStore` z `@iskra/core` i zachowuje się
// jak wzorcowa `MemoryBag` (test: testvectors/ack.json). MODEL_DANYCH.md, pkt 4 i 6.
// Zasady: zbiór po `id` (W-22.1), zapis przed pokazaniem sukcesu (W-05.3), `holdUntil` dla
// „Cofnij (5)” (W-05.2, W-06.3), przechowujemy i wysyłamy `raw` bez ponownego kodowania (W-20.1).
import Dexie, { type Table } from 'dexie';
import {
  BAG_MAX_BYTES, BAG_MAX_EVENTS, TOMBSTONE_MS, decodeWire, prioritize, toHex, verifySnapshot,
  type BagEntry, type Event, type IngestStore, type PrioClass, type SnapshotVerifyResult,
} from '@iskra/core';

/** Wpis w IndexedDB: `BagEntry` bez widoku `event` (odtwarzamy go z `raw`). */
export type StoredEntry = Omit<BagEntry, 'event'>;

export class IskraDb extends Dexie {
  events!: Table<StoredEntry, string>;
  tombstones!: Table<{ id8: string; until: number }, string>;
  meta!: Table<{ key: string; value: unknown }, string>;

  constructor(name = 'iskra') {
    super(name);
    this.version(1).stores({
      events: 'id, id8, author, receivedAt, type, ref',
      tombstones: 'id8, until',
      meta: 'key',
    });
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

  readonly db: IskraDb;

  constructor(db: IskraDb, o: { maxEvents?: number; maxBytes?: number } = {}) {
    this.db = db;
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

  /**
   * Migawka od węzła (pole `snap` w /api/sync) albo z meshu: tylko od zaufanego węzła i tylko nowsza
   * od znanej. Czyści torbę według `acked` jak `NODE_ACK` (MODEL_DANYCH.md, pkt 5; jak `MemoryBag`).
   */
  async acceptSnapshot(raw: Uint8Array, o: { trustedNodes: ReadonlySet<string>; now: number }): Promise<SnapshotVerifyResult> {
    const peek = verifySnapshot(raw, { ...o });
    if (!peek.ok) return peek;
    const key = `snap:${peek.snapshot.node}`;
    const cur = (await this.db.meta.get(key))?.value as { gen: number; raw: Uint8Array } | undefined;
    if (cur && peek.snapshot.gen <= cur.gen) return { ok: false, reason: 'stale' };
    await this.db.meta.put({ key, value: { gen: peek.snapshot.gen, raw } });
    if (peek.snapshot.acked?.length) await this.applyNodeAck(peek.snapshot.acked.map((x) => toHex(x)), undefined, o.now);
    else this.changed();
    return peek;
  }

  /** Do ramki `hello` i sesji plotki (W-J1.6): najnowsza migawka każdego węzła z `gen`. */
  async snapshotGens(): Promise<{ node: string; gen: number; raw: Uint8Array }[]> {
    const rows = await this.db.meta.where('key').startsWith('snap:').toArray();
    return rows.map((r) => {
      const v = r.value as { gen: number; raw: Uint8Array };
      return { node: r.key.slice(5), gen: v.gen, raw: v.raw };
    });
  }

  /** Najnowsza migawka od każdego węzła (Wire migawki). */
  async snapshots(): Promise<Uint8Array[]> {
    const rows = await this.db.meta.where('key').startsWith('snap:').toArray();
    return rows.map((r) => (r.value as { raw: Uint8Array }).raw);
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
