// Atrapa warstwy mesh (ITERACJE.md, pkt 0: „A3 na atrapie torby”). Prawdziwe zdarzenia
// z `core/` (podpis, Ingest, MemoryBag), trwałość w localStorage. Bez radia: sąsiadów symuluje
// `receive()` (testy, narzędzia deweloperskie). Zastępuje ją implementacja A2.
import {
  MemoryBag, createEvent, decodeWire, fromBase64, fromHex, generateKeyPair, ingest, keyPairFromSecret, prioClasses, toBase64, toHex,
  type BagEntry, type KeyPair, type Via,
} from '@iskra/core';
import { UNDO_MS, type BagItem, type Fix, type MeshApi, type MeshStatus, type PermissionKind, type PermissionsState, type Role } from './mesh.ts';

export type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };

export function memoryKV(): KV {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

/** Element prośby `/api/sync`: `[raw, hops]` dla własnych, `[raw, hops, via]` dla cudzych. */
export type SyncItem = [raw: Uint8Array, hops: number, via?: Via];
export type SyncReply = { acks: Uint8Array[]; out: Uint8Array[]; snap?: Uint8Array };
export type SyncTransport = (items: SyncItem[]) => Promise<SyncReply>;

type Persisted =[raw: string, hops: number, via: Via, own: 0 | 1, receivedAt: number, holdUntil?: number | null, deliveredAt?: number | null, trusted?: 0 | 1, expiresAt?: number | null];

const K_KEY = 'iskra.key';
const K_BAG = 'iskra.bag';
const K_TOMB = 'iskra.tombstones';
const K_SNAP = 'iskra.snapshots';
const K_PERM = 'iskra.fake.permissions';
const K_ROLE = 'iskra.role';
const K_ACK = 'iskra.lastAckAt';
const K_RELAYED = 'iskra.fake.relayed';

export type FakeMeshOptions = {
  kv: KV;
  trustedNodes: ReadonlySet<string>;
  clock?: () => number;
  fix?: () => Fix | undefined;
  battery?: () => number | undefined;
};

export class FakeMesh implements MeshApi {
  readonly bagStore = new MemoryBag();
  readonly key: KeyPair;
  readonly self: string;
  peers = 0;
  nodeReachable = false;
  lastAckAt?: number;
  counters = { received: 0, sent: 0, rejected: 0 };
  role: Role;
  /** Narzędzia deweloperskie: stała pozycja zamiast GPS. */
  devFix?: Fix;
  private listeners = new Set<(w: 'bag' | 'status') => void>();
  private readonly kv: KV;
  private readonly trusted: ReadonlySet<string>;
  private readonly clock: () => number;
  private readonly fixFn: () => Fix | undefined;
  private readonly batteryFn: () => number | undefined;

  constructor(o: FakeMeshOptions) {
    this.kv = o.kv;
    this.trusted = o.trustedNodes;
    this.clock = o.clock ?? Date.now;
    this.fixFn = o.fix ?? (() => undefined);
    this.batteryFn = o.battery ?? (() => undefined);
    const sk = this.kv.getItem(K_KEY);
    this.key = sk ? keyPairFromSecret(fromHex(sk)) : generateKeyPair();
    if (!sk) this.kv.setItem(K_KEY, toHex(this.key.secretKey)); // W-02.1: klucz przy pierwszym uruchomieniu
    this.self = toHex(this.key.publicKey);
    this.role = (this.kv.getItem(K_ROLE) as Role | null) ?? 'resident';
    const ack = Number(this.kv.getItem(K_ACK));
    if (ack > 0) this.lastAckAt = ack;
    for (const [id, peers] of JSON.parse(this.kv.getItem(K_RELAYED) ?? '[]') as [string, string[]][]) this.relayed.set(id, new Set(peers));
    this.load();
  }

  // ── trwałość ──────────────────────────────────────────────────────────────

  private load(): void {
    const items = JSON.parse(this.kv.getItem(K_BAG) ?? '[]') as Persisted[];
    for (const [raw, hops, via, own, receivedAt, holdUntil, deliveredAt, trusted, expiresAt] of items) {
      const bytes = fromBase64(raw);
      const event = decodeWire(bytes);
      const entry: BagEntry = {
        id: event.id, id8: event.id.slice(0, 16), raw: bytes, event, type: event.type, author: event.author, ts: event.ts,
        ref: event.data.ref instanceof Uint8Array ? toHex(event.data.ref) : undefined,
        prio: 4, hops, via, receivedAt, own: own === 1, trusted: trusted === 1,
        expiresAt: expiresAt ?? null,
        ...(holdUntil ? { holdUntil } : {}),
        ...(deliveredAt ? { deliveredAt } : {}),
      };
      this.bagStore.entries.set(entry.id, entry);
    }
    // klasy priorytetu liczymy od nowa na całej torbie
    const all = [...this.bagStore.entries.values()].map((e) => e.event);
    const cls = prioClasses(all);
    for (const e of this.bagStore.entries.values()) e.prio = cls.get(e.id) ?? 4;
    for (const [id8, until] of JSON.parse(this.kv.getItem(K_TOMB) ?? '[]') as [string, number][]) this.bagStore.tombstones.set(id8, until);
    for (const [node, gen, raw] of JSON.parse(this.kv.getItem(K_SNAP) ?? '[]') as [string, number, string][])
      this.bagStore.snapshots.set(node, { gen, raw: fromBase64(raw) });
  }

  private save(): void {
    const items: Persisted[] = [...this.bagStore.entries.values()].map((e) => [
      toBase64(e.raw), e.hops, e.via, e.own ? 1 : 0, e.receivedAt, e.holdUntil ?? null, e.deliveredAt ?? null, e.trusted ? 1 : 0, e.expiresAt,
    ]);
    this.kv.setItem(K_BAG, JSON.stringify(items));
    this.kv.setItem(K_TOMB, JSON.stringify([...this.bagStore.tombstones]));
    this.kv.setItem(K_SNAP, JSON.stringify([...this.bagStore.snapshots].map(([n, s]) => [n, s.gen, toBase64(s.raw)])));
  }

  private emit(w: 'bag' | 'status'): void {
    for (const cb of this.listeners) cb(w);
  }

  // ── MeshApi ───────────────────────────────────────────────────────────────

  async start(): Promise<void> {
    this.emit('status');
  }

  /** Atrapa zna wszystkie zgody; `undefined` w stanie znaczy „wtyczka tego nie obsługuje” (consent.ts). */
  async permissions(): Promise<PermissionsState> {
    const all: PermissionsState = { nearby: 'prompt', location: 'prompt', notifications: 'prompt', battery: 'prompt', sms: 'prompt' };
    return { ...all, ...JSON.parse(this.kv.getItem(K_PERM) ?? '{}') };
  }

  /** Atrapa: te zgody „użytkownik odrzuca” (testy, iskraDev.denyPermissions). */
  denyKinds = new Set<PermissionKind>();

  async requestPermissions(o?: { kinds: PermissionKind[] }): Promise<PermissionsState> {
    const p = await this.permissions();
    for (const k of o?.kinds ?? (['nearby', 'location'] as const)) p[k] = this.denyKinds.has(k) ? 'denied' : 'granted';
    this.kv.setItem(K_PERM, JSON.stringify(p));
    return p;
  }

  async identity(): Promise<{ publicKey: string }> {
    return { publicKey: this.self };
  }

  async publish(o: { type: Parameters<MeshApi['publish']>[0]['type']; data: Record<string, unknown> }): Promise<{ id: string }> {
    const now = this.clock();
    const e = createEvent({ secretKey: this.key.secretKey, publicKey: this.key.publicKey, type: o.type, ts: now, data: o.data });
    const r = await ingest({ raw: e.raw, via: 'self', hops: 0, now }, this.bagStore, { trustedNodes: this.trusted, self: this.self });
    if (r.status !== 'accepted') throw new Error(`zapis odrzucony: ${JSON.stringify(r)}`);
    const entry = this.bagStore.get(e.id)!;
    if (['SOS', 'HAZARD'].includes(o.type)) entry.holdUntil = now + UNDO_MS;
    this.save(); // zapis przed sukcesem (W-05.3)
    this.emit('bag');
    this.emit('status');
    return { id: e.id };
  }

  async cancel(o: { id: string }): Promise<{ ok: boolean }> {
    const e = this.bagStore.get(o.id);
    if (!e || !e.own || e.holdUntil === undefined || e.holdUntil <= this.clock()) return { ok: false };
    this.bagStore.entries.delete(o.id);
    // razem ze zgłoszeniem znikają moje dopiski do niego (np. „Są ranni”)
    for (const x of [...this.bagStore.entries.values()]) if (x.own && x.ref === o.id) this.bagStore.entries.delete(x.id);
    this.save();
    this.emit('bag');
    this.emit('status');
    return { ok: true };
  }

  async bag(): Promise<BagItem[]> {
    return [...this.bagStore.entries.values()].map((e) => ({
      event: e.event, hops: e.hops, via: e.via, own: e.own,
      ...(e.deliveredAt !== undefined ? { deliveredAt: e.deliveredAt } : {}),
      ...(e.holdUntil !== undefined ? { holdUntil: e.holdUntil } : {}),
      ...(this.relayed.has(e.id) ? { relayedTo: this.relayed.get(e.id)!.size } : {}),
    }));
  }

  /** Atrapa radia: id zdarzenia → różne telefony, którym je przekazano (W-06.7; w MVP liczy wtyczka A2). */
  private relayed = new Map<string, Set<string>>();

  relayTo(id: string, peer: string): void {
    const s = this.relayed.get(id) ?? new Set<string>();
    s.add(peer);
    this.relayed.set(id, s);
    this.kv.setItem(K_RELAYED, JSON.stringify([...this.relayed].map(([k, v]) => [k, [...v]])));
    this.emit('bag');
  }

  async snapshots(): Promise<Uint8Array[]> {
    return [...this.bagStore.snapshots.values()].map((s) => s.raw);
  }

  async status(): Promise<MeshStatus> {
    const carried = [...this.bagStore.entries.values()].filter((e) => !e.trusted && !e.deliveredAt && !(e.own && e.holdUntil && e.holdUntil > this.clock()));
    return {
      mode: 'active',
      peersNearby: this.peers,
      carrying: carried.length,
      carryingSos: carried.filter((e) => e.type === 'SOS').length,
      node: { reachable: this.nodeReachable, ...(this.lastAckAt ? { lastAckAt: this.lastAckAt } : {}) },
      links: [
        { name: 'mesh', state: this.peers > 0 ? 'working' : 'idle' },
        { name: 'node', state: this.nodeReachable ? 'working' : 'idle' },
      ],
      counters: { ...this.counters },
    };
  }

  async setRole(o: { role: Role }): Promise<void> {
    this.role = o.role;
    this.kv.setItem(K_ROLE, o.role);
  }

  async lastFix(): Promise<Fix | undefined> {
    return this.devFix ?? this.fixFn();
  }

  async battery(): Promise<number | undefined> {
    return this.batteryFn();
  }

  onChange(cb: (w: 'bag' | 'status') => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  // ── atrapa radia ──────────────────────────────────────────────────────────

  /** Zdarzenie od „sąsiada” albo węzła, przez ten sam Ingest co w prawdziwej torbie. */
  async receive(raw: Uint8Array, via: Via, hops: number): Promise<string> {
    const r = await ingest({ raw, via, hops, now: this.clock() }, this.bagStore, { trustedNodes: this.trusted, self: this.self });
    if (r.status === 'rejected') this.counters.rejected++;
    else if (r.status === 'accepted') {
      this.counters.received++;
      if (r.trusted && r.event.type === 'NODE_ACK') this.setLastAck(this.clock());
    }
    this.save();
    this.emit('bag');
    this.emit('status');
    return r.status;
  }

  /** Migawka od węzła albo z mesh (W-J1.6). */
  receiveSnapshot(raw: Uint8Array): boolean {
    const r = this.bagStore.acceptSnapshot(raw, { trustedNodes: this.trusted, now: this.clock() });
    if (r.ok) {
      this.save();
      this.emit('bag');
    }
    return r.ok;
  }

  /**
   * Synchronizacja z węzłem (kontrakt `/api/sync`, server/README.md). Na atrapie zamiast A2:
   * oddaje torbę bez zdarzeń zaufanych węzłów i bez wstrzymanych („Cofnij”), przyjmuje
   * `acks` i `out` przez Ingest, migawkę przez `acceptSnapshot`.
   */
  async syncWith(send: SyncTransport): Promise<boolean> {
    const now = this.clock();
    const items: SyncItem[] = this.bagStore.forNode(now).map((e) => (e.own || e.via === 'self' ? [e.raw, 0] : [e.raw, e.hops, e.via]));
    let r: SyncReply;
    try {
      r = await send(items);
    } catch {
      if (this.nodeReachable) {
        this.nodeReachable = false;
        this.emit('status');
      }
      return false;
    }
    this.nodeReachable = true;
    this.counters.sent += items.length;
    for (const raw of [...r.acks, ...r.out]) await this.receive(raw, 'node', 0);
    if (r.snap) this.receiveSnapshot(r.snap);
    // „sztab: X temu” (W-25.1) = ostatni kontakt z węzłem, także gdy nie było nic nowego do potwierdzenia
    this.setLastAck(now);
    this.emit('status');
    return true;
  }

  private setLastAck(at: number): void {
    if (this.lastAckAt !== undefined && this.lastAckAt >= at) return;
    this.lastAckAt = at;
    this.kv.setItem(K_ACK, String(at));
  }

  setPeers(n: number): void {
    this.peers = n;
    this.emit('status');
  }
}
