// Mesh w wersji DEMO: torba (Dexie) + sesje plotki (TS) + wtyczka Nearby (Kotlin) + sync z węzłem.
// To jest kontrakt A2 ↔ A3 („interfejs torby”, ITERACJE.md, pkt 1); opis w app/src/mesh/README.md.
// Od MVP te same metody da wtyczka `Mesh` z `MeshService` w Kotlinie (PLAN.md, pkt 6).
import {
  createEvent, ingest, jsonSafe, trustedSet, type BagEntry, type EventType, type IngestOptions, type Via,
} from '@iskra/core';
import nodesFile from '../../../seed/nodes.json';
import { DexieBag, IskraDb } from './bag.ts';
import { GossipSession, bagGossipStore } from './gossip.ts';
import { loadOrCreateIdentity, type Identity } from './identity.ts';
import { Nearby, SERVICE_ID, b64ToBytes, bytesToB64, type NearbyPermissions, type NearbyPlugin } from './nearby.ts';
import { NodeSync, type FetchLike, type NodeSyncState } from './sync.ts';

/** Domyślny adres węzła: hotspot Windows (laptop = 192.168.137.1). Zmiana: `VITE_NODE_URL` albo `setNodeUrl`. */
export const DEFAULT_NODE_URL: string =
  (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_NODE_URL ?? 'http://192.168.137.1:5080';
/** „Cofnij (5)”: przez tyle ms nic nie wychodzi z telefonu (W-05.2). */
export const HOLD_MS = 5_000;
const TICK_MS = 5_000;
const NODE_URL_KEY = 'iskra.nodeUrl';

/** Zdarzenie z torby w postaci dla UI (bstr jako hex). */
export type BagItem = {
  id: string;
  id8: string;
  type: EventType;
  author: string;
  ts: number;
  data: Record<string, unknown>;
  ref?: string;
  prio: number;
  hops: number;
  via: Via;
  receivedAt: number;
  own: boolean;
  trusted: boolean;
  /** Własne: do kiedy działa „Cofnij”. */
  holdUntil?: number;
  /** Własne: kiedy węzeł potwierdził (`NODE_ACK`): „✓ dotarło do sztabu”. */
  deliveredAt?: number;
  /** Wire w base64 (dla `decodeWire` w logice stanu). */
  raw: string;
};

export type Neighbor = { endpointId: string; name: string; since: number };

export type MeshStatus = {
  self: string;
  running: boolean;
  permissions?: NearbyPermissions;
  advertising: boolean;
  discovering: boolean;
  /** Widziane, ale jeszcze nie połączone. */
  found: number;
  neighbors: Neighbor[];
  /** „Niosę N”: niepotwierdzone zdarzenia w torbie (bez zdarzeń zaufanych węzłów). */
  carrying: number;
  carryingSos: number;
  node: NodeSyncState;
};

export type MeshOptions = {
  dbName?: string;
  plugin?: NearbyPlugin;
  nodeUrl?: string;
  fetch?: FetchLike;
  trustedNodes?: Iterable<string>;
  now?: () => number;
  /** Nazwa w ogłoszeniu Nearby (domyślnie losowa, nowa przy każdym starcie). */
  name?: string;
  syncIntervalMs?: number;
  holdMs?: number;
  /** Bez kopii logu w konsoli (testy). W aplikacji konsola WebView trafia do `adb logcat`. */
  quiet?: boolean;
};

export function toBagItem(e: BagEntry): BagItem {
  return {
    id: e.id,
    id8: e.id8,
    type: e.type,
    author: e.author,
    ts: e.ts,
    data: jsonSafe(e.event.data) as Record<string, unknown>,
    ref: e.ref,
    prio: e.prio,
    hops: e.hops,
    via: e.via,
    receivedAt: e.receivedAt,
    own: e.own,
    trusted: e.trusted,
    holdUntil: e.holdUntil,
    deliveredAt: e.deliveredAt,
    raw: bytesToB64(e.raw),
  };
}

function randomName(): string {
  const b = new Uint8Array(4);
  crypto.getRandomValues(b);
  return 'iskra-' + [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function readStoredUrl(): string | undefined {
  try {
    return globalThis.localStorage?.getItem(NODE_URL_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

export class Mesh {
  readonly bag: DexieBag;
  readonly identity: Identity;
  readonly name: string;
  readonly sync: NodeSync;
  private readonly plugin: NearbyPlugin;
  private readonly opts: IngestOptions;
  private readonly now: () => number;
  private readonly holdMs: number;
  private readonly quiet: boolean;
  private nodeUrl: string;
  private sessions = new Map<string, GossipSession>();
  private neighbors = new Map<string, Neighbor>();
  private st = { running: false, advertising: false, discovering: false, found: 0 };
  private permissions: NearbyPermissions | undefined;
  private counts = { carrying: 0, carryingSos: 0 };
  private bagListeners = new Set<() => void>();
  private statusListeners = new Set<(s: MeshStatus) => void>();
  private handles: { remove(): Promise<void> }[] = [];
  private tick: ReturnType<typeof setInterval> | undefined;
  private pushScheduled = false;
  readonly logs: string[] = [];
  /** Liczniki do diagnostyki (W-25.2): przyjęte i odrzucone od sąsiadów i węzła, wysłane sąsiadom. */
  readonly counters = { received: 0, sent: 0, rejected: 0 };

  private constructor(db: IskraDb, identity: Identity, o: MeshOptions) {
    this.bag = new DexieBag(db);
    this.identity = identity;
    this.plugin = o.plugin ?? Nearby;
    this.now = o.now ?? Date.now;
    this.holdMs = o.holdMs ?? HOLD_MS;
    this.quiet = o.quiet ?? false;
    this.name = o.name ?? randomName();
    this.nodeUrl = o.nodeUrl ?? readStoredUrl() ?? DEFAULT_NODE_URL;
    this.opts = {
      trustedNodes: new Set([...(o.trustedNodes ?? trustedSet(nodesFile))].map((k) => k.toLowerCase())),
      self: identity.publicKeyHex,
      mode: 'phone',
    };
    this.sync = new NodeSync({
      bag: this.bag,
      url: () => this.nodeUrl,
      ingestOptions: this.opts,
      fetch: o.fetch,
      now: this.now,
      intervalMs: o.syncIntervalMs,
      onState: () => this.emitStatus(),
      onIngest: (r) => {
        if (r.status === 'accepted') this.counters.received++;
        else if (r.status === 'rejected') this.counters.rejected++;
      },
    });
    this.bag.onChange(() => this.onBagChanged());
  }

  /** Otwiera torbę i tożsamość. Radio i sync startują dopiero w `start()`. */
  static async open(o: MeshOptions = {}): Promise<Mesh> {
    const db = new IskraDb(o.dbName);
    await db.open();
    const identity = await loadOrCreateIdentity(db);
    const m = new Mesh(db, identity, o);
    await m.recount();
    return m;
  }

  /** Mój klucz publiczny (hex). */
  get self(): string {
    return this.identity.publicKeyHex;
  }

  // ── zdarzenia (A3) ─────────────────────────────────────────────────────────

  /**
   * Tworzy, podpisuje i zapisuje własne zdarzenie z oknem „Cofnij” (`holdMs`, domyślnie 5 s).
   * Promise kończy się PO zapisie w torbie (W-05.3): dopiero wtedy UI pokazuje sukces.
   */
  async publish(type: EventType, data: Record<string, unknown>, o: { holdMs?: number } = {}): Promise<BagItem> {
    const now = this.now();
    const ev = createEvent({ secretKey: this.identity.secretKey, publicKey: this.identity.publicKey, type, ts: now, data });
    const hold = o.holdMs ?? this.holdMs;
    const store = hold > 0 ? this.bag.withHold(now + hold) : this.bag;
    const r = await ingest({ raw: ev.raw, via: 'self', hops: 0, now }, store, this.opts);
    if (r.status !== 'accepted') throw new Error(`zdarzenie nie trafiło do torby: ${r.status}${'reason' in r ? ` (${r.reason})` : ''}`);
    if (hold > 0) setTimeout(() => this.schedulePush(), hold + 50);
    this.log(`nowe ${type} ${r.entry.id8}${hold > 0 ? `, wyjdzie za ${hold / 1000} s` : ''}`);
    return { ...toBagItem(r.entry), holdUntil: hold > 0 ? now + hold : undefined };
  }

  /**
   * „Cofnij”: `true`, jeśli zdarzenie usunięto, zanim cokolwiek wyszło z telefonu.
   * Razem z nim znikają moje wstrzymane dopiski do niego (np. „Są ranni”, `SURVEY {ref}`).
   */
  async undo(id: string): Promise<boolean> {
    const now = this.now();
    const ok = await this.bag.undo(id, now);
    if (ok) for (const e of await this.bag.all()) if (e.own && e.ref === id) await this.bag.undo(e.id, now);
    return ok;
  }

  /** Ingest dla tego telefonu (zaufane węzły, mój klucz). */
  get ingestOptions(): IngestOptions {
    return this.opts;
  }

  /** Cała torba, w kolejności priorytetu. */
  async list(): Promise<BagItem[]> {
    return (await this.bag.all()).map(toBagItem);
  }

  /** Zmiana torby (nowe zdarzenie, potwierdzenie, cofnięcie). */
  onChange(fn: () => void): () => void {
    this.bagListeners.add(fn);
    return () => this.bagListeners.delete(fn);
  }

  status(): MeshStatus {
    return {
      self: this.self,
      running: this.st.running,
      permissions: this.permissions,
      advertising: this.st.advertising,
      discovering: this.st.discovering,
      found: this.st.found,
      neighbors: [...this.neighbors.values()],
      carrying: this.counts.carrying,
      carryingSos: this.counts.carryingSos,
      node: { ...this.sync.state },
    };
  }

  onStatus(fn: (s: MeshStatus) => void): () => void {
    this.statusListeners.add(fn);
    return () => this.statusListeners.delete(fn);
  }

  getNodeUrl(): string {
    return this.nodeUrl;
  }
  setNodeUrl(url: string): void {
    this.nodeUrl = url.trim();
    try {
      globalThis.localStorage?.setItem(NODE_URL_KEY, this.nodeUrl);
    } catch {
      /* bez localStorage: tylko do restartu */
    }
    this.emitStatus();
  }

  // ── radio i węzeł ──────────────────────────────────────────────────────────

  checkPermissions(): Promise<NearbyPermissions> {
    return this.plugin.checkPermissions();
  }
  /** Ekran zgód (A3) woła to po wyjaśnieniu „po co”. */
  async requestPermissions(): Promise<NearbyPermissions> {
    this.permissions = await this.plugin.requestPermissions();
    this.emitStatus();
    return this.permissions;
  }

  /** Startuje Nearby (ogłaszanie + szukanie), sync z węzłem i `keepAwake`. */
  async start(o: { keepAwake?: boolean } = {}): Promise<void> {
    if (this.st.running) return;
    this.st.running = true;
    const p = this.plugin;
    this.handles.push(
      await p.addListener('log', (e) => this.log(`[nearby] ${e.msg}`)),
      await p.addListener('state', (e) => {
        Object.assign(this.st, { advertising: e.advertising, discovering: e.discovering, found: e.found });
        this.emitStatus();
      }),
      await p.addListener('connected', (e) => this.onConnected(e.endpointId, e.name)),
      await p.addListener('disconnected', (e) => this.onDisconnected(e.endpointId)),
      await p.addListener('bytes', (e) => void this.sessions.get(e.endpointId)?.onFrame(b64ToBytes(e.data))),
    );
    this.permissions = await p.checkPermissions().catch(() => undefined);
    if (o.keepAwake !== false) await p.setKeepAwake({ on: true }).catch(() => undefined);
    try {
      await p.start({ serviceId: SERVICE_ID, name: this.name });
      this.log(`start jako ${this.name}`);
    } catch (e) {
      this.log(`Nearby nie wystartowało: ${(e as Error).message}`);
    }
    this.sync.start();
    this.tick = setInterval(() => {
      void this.bag.expire(this.now());
      this.schedulePush();
    }, TICK_MS);
    this.emitStatus();
  }

  async stop(): Promise<void> {
    if (!this.st.running) return;
    this.st.running = false;
    this.sync.stop();
    if (this.tick) clearInterval(this.tick);
    for (const s of this.sessions.values()) s.close();
    this.sessions.clear();
    this.neighbors.clear();
    for (const h of this.handles.splice(0)) await h.remove();
    await this.plugin.stop().catch(() => undefined);
    this.emitStatus();
  }

  /** Natychmiastowy sync z węzłem (np. przycisk „Wyślij teraz” w diagnostyce). */
  syncNow() {
    return this.sync.syncOnce();
  }

  // ── wewnętrzne ─────────────────────────────────────────────────────────────

  private onConnected(endpointId: string, name: string): void {
    this.sessions.get(endpointId)?.close();
    const s = new GossipSession({
      store: bagGossipStore(this.bag, this.opts),
      send: (b) => this.plugin.send({ endpointId, data: bytesToB64(b) }),
      now: this.now,
      log: (m) => this.log(`[${name}] ${m}`),
      onAccepted: (r) => {
        this.counters.received++;
        this.log(`[${name}] przyjęto ${r.event.type} ${r.entry.id8}, ${r.entry.hops} przeskok(i)`);
      },
      onRejected: () => void this.counters.rejected++,
      onSent: (n) => void (this.counters.sent += n),
    });
    this.sessions.set(endpointId, s);
    this.neighbors.set(endpointId, { endpointId, name, since: this.now() });
    this.log(`połączono z ${name}`);
    void s.start();
    this.emitStatus();
  }

  private onDisconnected(endpointId: string): void {
    this.sessions.get(endpointId)?.close();
    this.sessions.delete(endpointId);
    const n = this.neighbors.get(endpointId);
    this.neighbors.delete(endpointId);
    this.log(`rozłączono z ${n?.name ?? endpointId}`);
    this.emitStatus();
  }

  private onBagChanged(): void {
    for (const fn of this.bagListeners) fn();
    this.schedulePush();
    void this.recount().then(() => this.emitStatus());
  }

  /** Plotka gorliwa do wszystkich połączonych sąsiadów (zbiorczo, raz na serię zmian). */
  private schedulePush(): void {
    if (this.pushScheduled) return;
    this.pushScheduled = true;
    queueMicrotask(() => {
      this.pushScheduled = false;
      for (const s of this.sessions.values()) void s.push();
    });
  }

  private async recount(): Promise<void> {
    let carrying = 0;
    let carryingSos = 0;
    for (const e of await this.bag.all()) {
      if (e.trusted || e.deliveredAt !== undefined) continue;
      carrying++;
      if (e.type === 'SOS') carryingSos++;
    }
    this.counts = { carrying, carryingSos };
  }

  private emitStatus(): void {
    const s = this.status();
    for (const fn of this.statusListeners) fn(s);
  }

  log(msg: string): void {
    const d = new Date(this.now());
    const line = `${d.toTimeString().slice(0, 8)} ${msg}`;
    this.logs.push(line);
    if (this.logs.length > 300) this.logs.shift();
    if (!this.quiet) console.info('[mesh]', msg);
  }

  /** Sesje (testy, diagnostyka). */
  sessionFor(endpointId: string): GossipSession | undefined {
    return this.sessions.get(endpointId);
  }
}
