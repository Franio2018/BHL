// Torba w pamięci: wzorcowa implementacja `IngestStore` (testy, symulator, wektor ack.json).
// Torbę na telefonie (Dexie) robi A2 według tych samych reguł (MODEL_DANYCH.md, pkt 4 i 6).
import { prioritize, type PrioClass } from './prioritize.ts';
import type { Event } from './events.ts';
import type { BagEntry, IngestStore } from './ingest.ts';
import { toHex } from './bytes.ts';
import { verifySnapshot, type SnapshotVerifyResult } from './signed-snapshot.ts';

export const TOMBSTONE_MS = 48 * 3_600_000;
export const BAG_MAX_EVENTS = 500;
export const BAG_MAX_BYTES = 1_000_000;

export class MemoryBag implements IngestStore {
  entries = new Map<string, BagEntry>();
  tombstones = new Map<string, number>(); // id8 → until
  snapshots = new Map<string, { gen: number; raw: Uint8Array }>(); // węzeł → najnowsza migawka
  private readonly maxEvents: number;
  private readonly maxBytes: number;

  constructor(o: { maxEvents?: number; maxBytes?: number } = {}) {
    this.maxEvents = o.maxEvents ?? BAG_MAX_EVENTS;
    this.maxBytes = o.maxBytes ?? BAG_MAX_BYTES;
  }

  hasTombstone(id8: string): boolean {
    return this.tombstones.has(id8);
  }
  get(id: string): BagEntry | undefined {
    return this.entries.get(id);
  }
  updateHops(id: string, hops: number): void {
    const e = this.entries.get(id);
    if (e) e.hops = Math.min(e.hops, hops);
  }
  countRecent(author: string, since: number): { total: number; sos: number } {
    let total = 0;
    let sos = 0;
    for (const e of this.entries.values())
      if (e.author === author && e.receivedAt >= since) {
        total++;
        if (e.type === 'SOS') sos++;
      }
    return { total, sos };
  }
  hasInjuredSurveyFor(id: string): boolean {
    for (const e of this.entries.values()) if (e.type === 'SURVEY' && e.ref === id && e.event.data.injured === true) return true;
    return false;
  }
  setPrio(id: string, prio: PrioClass): void {
    const e = this.entries.get(id);
    if (e) e.prio = prio;
  }
  put(entry: BagEntry): void {
    this.entries.set(entry.id, entry);
    this.evict();
  }

  applyNodeAck(ids8: string[], _ack: Event | undefined, now: number): void {
    const set = new Set(ids8);
    for (const e of [...this.entries.values()]) {
      if (!set.has(e.id8) || e.trusted) continue;
      if (e.own) {
        e.deliveredAt ??= now;
      } else {
        this.entries.delete(e.id);
        this.tombstones.set(e.id8, now + TOMBSTONE_MS);
      }
    }
  }

  /**
   * Migawka z mesh albo od węzła: tylko od zaufanego węzła i tylko nowsza od znanej.
   * Telefon czyści torbę według `acked` tak samo jak po NODE_ACK (MODEL_DANYCH.md, pkt 5).
   */
  acceptSnapshot(raw: Uint8Array, o: { trustedNodes: ReadonlySet<string>; now: number }): SnapshotVerifyResult {
    const peek = verifySnapshot(raw, { ...o });
    if (!peek.ok) return peek;
    const current = this.snapshots.get(peek.snapshot.node);
    if (current && peek.snapshot.gen <= current.gen) return { ok: false, reason: 'stale' };
    this.snapshots.set(peek.snapshot.node, { gen: peek.snapshot.gen, raw });
    if (peek.snapshot.acked?.length) this.applyNodeAck(peek.snapshot.acked.map((x) => toHex(x)), undefined, o.now);
    return peek;
  }

  /** Usuwa przeterminowane wpisy i nagrobki. */
  expire(now: number): void {
    for (const e of [...this.entries.values()])
      if (!e.own && e.expiresAt !== null && e.expiresAt <= now) this.entries.delete(e.id);
    for (const [k, until] of [...this.tombstones]) if (until <= now) this.tombstones.delete(k);
  }

  /** Limity torby: najpierw cudze o najniższym priorytecie, potem najstarsze. SOS i własne zostają. */
  private evict(): void {
    let bytes = 0;
    for (const e of this.entries.values()) bytes += e.raw.length;
    if (this.entries.size <= this.maxEvents && bytes <= this.maxBytes) return;
    const victims = [...this.entries.values()]
      .filter((e) => !e.own && e.type !== 'SOS')
      .sort((a, b) => b.prio - a.prio || a.ts - b.ts || (a.id < b.id ? -1 : 1));
    for (const v of victims) {
      if (this.entries.size <= this.maxEvents && bytes <= this.maxBytes) break;
      this.entries.delete(v.id);
      bytes -= v.raw.length;
    }
  }

  /** Zdarzenia do rozsyłania, w kolejności wysyłki. */
  ordered(now?: number): BagEntry[] {
    const list = [...this.entries.values()].filter((e) => now === undefined || e.holdUntil === undefined || e.holdUntil <= now);
    const order = prioritize(list.map((e) => e.event));
    return order.map((ev) => this.entries.get(ev.id)!);
  }

  /** Co oddać węzłowi: bez zdarzeń zaufanych węzłów (MODEL_DANYCH.md, pkt 4, reguła 1). */
  forNode(now?: number): BagEntry[] {
    return this.ordered(now).filter((e) => !e.trusted);
  }
}
