// Logika węzła bez HTTP: przyjmowanie torby, NODE_ACK, ASSIGN, rejestr fałszywek, powiadomienia dla /ws.
import {
  createEvent, ingest, fromHex, toHex, shortId, shortIdHex, eventToJson, jsonSafe, REJECT_LABELS, decodeWire,
  NODE_ACK_MAX_IDS, ASSIGN_MAX_ALSO, SNAPSHOT_MAX_ACKED, SnapshotTooLarge, signSnapshot, findAuthorKey,
  type SnapshotView, type KeyPair, type Via, type IngestLimits, type RejectReason, type Event,
  snapshotContent,
} from '@iskra/core';
import { Store, type StoredEvent } from './store.ts';

export const OUT_WINDOW_MS = 24 * 3_600_000;

export type SyncItem = { raw: Uint8Array; hops?: number; via?: Via };
export type SyncResult = {
  acks: Uint8Array[]; // NODE_ACK (istniejące albo nowe) dla zdarzeń z tej torby
  out: Uint8Array[]; // ASSIGN i CLOSE węzła z ostatnich 24 h
  rejected: [index: number, reason: RejectReason][];
  newAcks: number;
  snap?: Uint8Array; // podpisana migawka `resident` (brak, gdy nie dało się jej policzyć)
};

/** Treść migawki: `snapshot()` z core/src/state (A3). Domyślnie pusta (zostaje `acked`). */
export type SnapshotContentFn = (events: Event[], view: SnapshotView) => { points: unknown[]; incidents: unknown[]; sos?: unknown[] };
export const emptySnapshotContent: SnapshotContentFn = (_events, view) =>
  view === 'staff' ? { points: [], incidents: [], sos: [] } : { points: [], incidents: [] };

/**
 * Treść migawki z `core/src/state` (A3): punkty, aktywne incydenty, w widoku `staff` też SOS.
 * Bez niej migawka ma tylko `acked`, a telefon po jej przyjęciu chowa z mapy wszystkie
 * potwierdzone zdarzenia: `merge()` uznaje je za objęte migawką (test S24 + A3, 5.12).
 */
export function stateSnapshotContent(o: { trustedNodes: Iterable<string>; seedAuthors?: Iterable<string> }): SnapshotContentFn {
  const trustedNodes = new Set([...o.trustedNodes].map((k) => k.toLowerCase()));
  const seedAuthors = o.seedAuthors ? new Set([...o.seedAuthors].map((k) => k.toLowerCase())) : undefined;
  return (events, view) => snapshotContent(events, view, { trustedNodes, ...(seedAuthors?.size ? { seedAuthors } : {}) });
}

export type NodeEventJson = Record<string, unknown> & { via: Via; hops: number; receivedAt: number };
export type NodeListener =
  | { kind: 'events'; items: NodeEventJson[] }
  | { kind: 'reject'; at: number; reason: RejectReason; detail?: string };

export type NodeOptions = {
  dbPath: string; // ':memory:' w testach
  key: KeyPair;
  /** Zaufane węzły z seed/nodes.json; własny klucz jest dodawany zawsze. */
  trustedNodes?: Iterable<string>;
  seed?: Uint8Array[];
  clock?: () => number;
  limits?: IngestLimits | false;
  snapshotContent?: SnapshotContentFn;
};

export function storedToJson(s: StoredEvent): NodeEventJson {
  return { ...eventToJson(decodeWire(s.raw)), via: s.via, hops: s.hops, receivedAt: s.receivedAt };
}

export class IskraNode {
  readonly store: Store;
  readonly key: KeyPair;
  readonly publicKey: string;
  readonly trusted: Set<string>;
  private readonly clock: () => number;
  private readonly limits: IngestLimits | false | undefined;
  private listeners = new Set<(m: NodeListener) => void>();
  private lastTs = 0;
  private readonly snapshotContent: SnapshotContentFn;
  private snapCache = new Map<SnapshotView, Uint8Array>();

  constructor(o: NodeOptions) {
    this.store = new Store(o.dbPath);
    this.key = o.key;
    this.publicKey = toHex(o.key.publicKey);
    this.trusted = new Set([...(o.trustedNodes ?? [])].map((k) => k.toLowerCase()));
    this.trusted.add(this.publicKey);
    this.clock = o.clock ?? Date.now;
    this.limits = o.limits;
    this.snapshotContent = o.snapshotContent ?? emptySnapshotContent;
  }

  /** Otwiera dziennik i wczytuje dane startowe. */
  static async create(o: NodeOptions): Promise<IskraNode> {
    const node = new IskraNode(o);
    if (o.seed) await node.loadSeed(o.seed);
    return node;
  }

  /** Dane startowe do dziennika (idempotentnie). */
  async loadSeed(raws: Uint8Array[]): Promise<void> {
    for (const raw of raws) {
      const r = await ingest({ raw, via: 'node', hops: 0, now: this.clock() }, this.store, { trustedNodes: this.trusted, mode: 'node', limits: false });
      if (r.status === 'rejected') throw new Error(`seed odrzucony: ${r.reason} ${r.detail ?? ''}`);
    }
  }

  on(fn: (m: NodeListener) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(m: NodeListener): void {
    if (m.kind === 'events') this.snapCache.clear();
    for (const fn of this.listeners) fn(m);
  }

  /** Czas dla zdarzeń węzła: rosnący, żeby kolejne ASSIGN/NODE_ACK miały różne ts. */
  private now(): number {
    this.lastTs = Math.max(this.clock(), this.lastTs + 1);
    return this.lastTs;
  }

  private sign(type: 'NODE_ACK' | 'ASSIGN' | 'CLOSE', data: Record<string, unknown>): Event {
    return createEvent({ secretKey: this.key.secretKey, publicKey: this.key.publicKey, type, ts: this.now(), data });
  }

  private async putOwn(e: Event): Promise<void> {
    const r = await ingest({ raw: e.raw, via: 'node', hops: 0, now: this.clock() }, this.store, { trustedNodes: this.trusted, mode: 'node' });
    if (r.status !== 'accepted') throw new Error(`własne zdarzenie węzła nieprzyjęte: ${JSON.stringify(r)}`);
  }

  /** POST /api/sync: torba telefonu → potwierdzenia i `out` (MODEL_DANYCH.md, pkt 4). */
  async sync(items: SyncItem[]): Promise<SyncResult> {
    const now = this.clock();
    const rejected: SyncResult['rejected'] = [];
    const toAck: string[] = []; // id8 zdarzeń do potwierdzenia
    const fresh: StoredEvent[] = [];

    for (let i = 0; i < items.length; i++) {
      const { raw, hops = 0 } = items[i]!;
      const via: Via = items[i]!.via ?? (hops > 0 ? 'mesh' : 'node');
      const r = await ingest({ raw, via, hops, now }, this.store, { trustedNodes: this.trusted, mode: 'node', limits: this.limits });
      if (r.status === 'rejected') {
        rejected.push([i, r.reason]);
        this.store.addReject(now, r.reason, raw, r.detail);
        this.emit({ kind: 'reject', at: now, reason: r.reason, detail: r.detail });
        continue;
      }
      if (r.status === 'accepted') {
        fresh.push(this.store.getEvent(r.event.id)!);
        if (!r.trusted) toAck.push(shortIdHex(r.event.id));
      } else if (r.status === 'duplicate') {
        // Reguła 3: zdarzeń zaufanego węzła nie potwierdzamy. Reguła 4: potwierdzone → istniejący NODE_ACK.
        const s = this.store.getEvent(r.id);
        if (s && !this.trusted.has(s.author)) toAck.push(shortIdHex(r.id));
      }
    }

    const acks = new Map<string, Uint8Array>(); // hex raw → raw (bez powtórzeń)
    const missing: string[] = [];
    for (const id8 of new Set(toAck)) {
      const existing = this.store.ackFor(id8);
      if (existing) acks.set(toHex(existing), existing);
      else missing.push(id8);
    }
    let newAcks = 0;
    for (let i = 0; i < missing.length; i += NODE_ACK_MAX_IDS) {
      const chunk = missing.slice(i, i + NODE_ACK_MAX_IDS);
      const ack = this.sign('NODE_ACK', { ids: chunk.map((x) => fromHex(x)) });
      await this.putOwn(ack);
      this.store.saveAck(chunk, ack.raw);
      acks.set(toHex(ack.raw), ack.raw);
      fresh.push(this.store.getEvent(ack.id)!);
      newAcks++;
    }

    if (fresh.length) this.emit({ kind: 'events', items: fresh.map(storedToJson) });
    let snap: Uint8Array | undefined;
    try {
      snap = this.snapshot('resident');
    } catch (e) {
      console.error(`migawka: ${(e as Error).message}`); // potwierdzenia ważniejsze niż migawka
    }
    return { acks: [...acks.values()], out: this.out(now), rejected, newAcks, snap };
  }

  /** Zdarzenia węzła dla telefonów (pole `out`): ASSIGN i CLOSE {resolved} z ostatnich 24 h. */
  out(now = this.clock()): Uint8Array[] {
    const since = now - OUT_WINDOW_MS;
    const assigns = this.store.byType('ASSIGN', since);
    const closes = this.store.byType('CLOSE', since).filter((s) => s.author === this.publicKey);
    return [...assigns, ...closes].sort((a, b) => a.ts - b.ts).map((s) => s.raw);
  }

  /** Szuka zgłoszenia po id (hex 64) albo krótkim id (hex 16). */
  private findReport(id: string): StoredEvent {
    const ref = id.length === 64 ? this.store.getEvent(id.toLowerCase()) : this.store.findById8(id.toLowerCase());
    if (!ref) throw new Error(`nieznane zgłoszenie ${id}`);
    if (!['SOS', 'HAZARD', 'SURVEY'].includes(ref.type)) throw new Error(`zgłoszenie ${id} to ${ref.type}, nie SOS/HAZARD`);
    return ref;
  }

  /**
   * „Zamknij” na dashboardzie: węzeł tworzy CLOSE {ref, reason: resolved} swoim kluczem (W-37.6).
   * `ref` = zgłoszenie (dla incydentu: jego id, czyli najstarsze zgłoszenie). Powtórne zamknięcie zwraca istniejące CLOSE.
   */
  async close(o: { ref: string }): Promise<Event> {
    const ref = this.findReport(o.ref);
    const existing = this.store
      .byType('CLOSE')
      .find((s) => s.author === this.publicKey && s.ref === ref.id);
    if (existing) return decodeWire(existing.raw);
    const e = this.sign('CLOSE', { ref: fromHex(ref.id), reason: 'resolved' });
    await this.putOwn(e);
    this.emit({ kind: 'events', items: [storedToJson(this.store.getEvent(e.id)!)] });
    return e;
  }

  /**
   * „Wyślij pomoc”: węzeł tworzy ASSIGN swoim kluczem (W-38.2).
   * `ref` = id zgłoszenia (hex 64 albo krótkie hex 16), `team` = id zdarzenia TEAM (hex 64 albo 16),
   * `also` = najwyżej 2 krótkie id innych zgłoszeń z incydentu.
   */
  async assign(o: { ref: string; team: string; also?: string[] }): Promise<Event> {
    const ref = this.findReport(o.ref);
    const team = o.team.length === 64 ? this.store.getEvent(o.team.toLowerCase()) : this.store.findById8(o.team.toLowerCase(), 'TEAM');
    if (!team || team.type !== 'TEAM') throw new Error(`nieznana ekipa ${o.team}`);
    const also = [...new Set((o.also ?? []).map((x) => x.toLowerCase().slice(0, 16)))]
      .filter((x) => x !== shortIdHex(ref.id))
      .slice(0, ASSIGN_MAX_ALSO);
    const data: Record<string, unknown> = { ref: fromHex(ref.id), team: shortId(team.id) };
    if (also.length) data.also = also.map((x) => fromHex(x));
    const e = this.sign('ASSIGN', data);
    await this.putOwn(e);
    this.emit({ kind: 'events', items: [storedToJson(this.store.getEvent(e.id)!)] });
    return e;
  }

  /**
   * Podpisana migawka (W-J1.6). Przeliczana po każdej zmianie dziennika, `gen` rośnie.
   * Gdy przekracza 24 KB, skracamy `acked`.
   */
  snapshot(view: SnapshotView): Uint8Array {
    const cached = this.snapCache.get(view);
    if (cached) return cached;
    const events = this.store.all().map((s) => decodeWire(s.raw));
    const content = this.snapshotContent(events, view);
    if (view === 'resident') {
      const sosAuthors = new Set(events.filter((e) => e.type === 'SOS').map((e) => e.author));
      const leak = findAuthorKey(content, sosAuthors);
      if (leak) throw new Error(`migawka resident zawiera klucz autora SOS (${leak}); W-17.6`);
    }
    const gen = this.now();
    for (let n = SNAPSHOT_MAX_ACKED; ; n = Math.floor(n / 2)) {
      try {
        const raw = signSnapshot({ view, ...content, acked: this.store.recentAcked(n) }, this.key, gen);
        this.snapCache.set(view, raw);
        return raw;
      } catch (e) {
        if (!(e instanceof SnapshotTooLarge) || n === 0) throw e;
      }
    }
  }

  teams(): { id: string; id8: string; name: string }[] {
    return this.store.byType('TEAM').map((s) => ({ id: s.id, id8: shortIdHex(s.id), name: String(decodeWire(s.raw).data.name) }));
  }

  status() {
    const rejects = this.store.rejectStats();
    return {
      node: this.publicKey,
      now: this.clock(),
      events: this.store.count(),
      rejected: Object.values(rejects).reduce((a, b) => a + b, 0),
      rejectsByReason: rejects,
    };
  }

  rejectsJson(limit = 100) {
    return this.store.rejects(limit).map((r) => ({
      at: r.at,
      reason: r.reason,
      label: REJECT_LABELS[r.reason as RejectReason] ?? r.reason,
      detail: r.detail,
      size: r.raw.length,
      raw: jsonSafe(r.raw),
    }));
  }

  eventsJson(): NodeEventJson[] {
    return this.store.all().map(storedToJson);
  }

  /** Zamyka dziennik (koniec pracy węzła). */
  shutdown(): void {
    this.store.close();
  }
}
