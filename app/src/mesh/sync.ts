// Wysyłka torby do węzła (W-17.1): `POST http://<IP>:5080/api/sync` w CBOR, bez kliknięcia,
// ponawiane co kilka sekund. Kontrakt A1 ↔ A2: server/README.md.
//   prośba     { events: [[raw, hops, via?], …] }
//   odpowiedź  { node, now, acks: [Wire…], out: [Wire…], rejected: [[index, reason], …], snap?: bstr }
// `acks` (NODE_ACK) i `out` (ASSIGN) przyjmujemy przez ten sam Ingest co z meshu. `snap` (podpisana
// migawka `resident`) zapisujemy w torbie; plotka zaniesie ją telefonom, które nie były przy węźle (W-J1.6).
import { decode, encode } from 'cborg';
import { ingest, type IngestOptions, type IngestResult } from '@iskra/core';
import type { DexieBag } from './bag.ts';

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: Uint8Array; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}>;

export type SyncReport = {
  at: number;
  sent: number;
  acks: number;
  out: number;
  /** Nowe zdarzenia z odpowiedzi przyjęte do torby (NODE_ACK, ASSIGN). */
  accepted: number;
  rejected: [index: number, reason: string][];
  /** Migawka z odpowiedzi: `accepted`, powód odrzucenia (`stale` = już mamy tę albo nowszą) albo brak. */
  snap?: 'accepted' | string;
};

export type NodeSyncState = {
  url: string;
  /** Ostatni udany sync (ms). */
  lastOkAt?: number;
  lastError?: string;
  lastReport?: SyncReport;
};

export type NodeSyncOptions = {
  bag: DexieBag;
  url: () => string;
  ingestOptions: IngestOptions;
  fetch?: FetchLike;
  now?: () => number;
  /** Odstęp między próbami (ms). Kryterium W-17.1: torba na węźle ≤ 10 s od wejścia do sieci. */
  intervalMs?: number;
  timeoutMs?: number;
  onState?: (s: NodeSyncState) => void;
  onIngest?: (r: IngestResult) => void;
};

export const SYNC_INTERVAL_MS = 5_000;
const VIA_FOR_NODE = new Set(['mesh', 'lora', 'sms', 'beacon']);

export function syncUrl(base: string): string {
  return base.replace(/\/+$/, '') + '/api/sync';
}

export class NodeSync {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running = false;
  private inFlight: Promise<SyncReport> | undefined;
  readonly state: NodeSyncState;

  constructor(private readonly o: NodeSyncOptions) {
    this.state = { url: o.url() };
  }

  private now(): number {
    return (this.o.now ?? Date.now)();
  }

  /** Jedna wymiana z węzłem. Rzuca wyjątek, gdy węzła nie ma. */
  syncOnce(): Promise<SyncReport> {
    this.inFlight ??= this.doSync().finally(() => (this.inFlight = undefined));
    return this.inFlight;
  }

  private async doSync(): Promise<SyncReport> {
    const url = syncUrl(this.o.url());
    this.state.url = this.o.url();
    const entries = await this.o.bag.forNode(this.now());
    const events = entries.map((e) => (VIA_FOR_NODE.has(e.via) ? [e.raw, e.hops, e.via] : [e.raw, e.hops]));
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
    const t = ctrl ? setTimeout(() => ctrl.abort(), this.o.timeoutMs ?? 4_000) : undefined;
    try {
      const f = this.o.fetch ?? (globalThis.fetch as unknown as FetchLike);
      const res = await f(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/cbor' },
        body: encode({ events }),
        signal: ctrl?.signal,
      });
      if (!res.ok) throw new Error(`węzeł odpowiedział ${res.status}`);
      const m = decode(new Uint8Array(await res.arrayBuffer())) as {
        acks?: Uint8Array[];
        out?: Uint8Array[];
        rejected?: [number, string][];
        snap?: Uint8Array;
      };
      const acks = Array.isArray(m.acks) ? m.acks : [];
      const out = Array.isArray(m.out) ? m.out : [];
      let accepted = 0;
      for (const raw of [...acks, ...out]) {
        if (!(raw instanceof Uint8Array)) continue;
        const r = await ingest({ raw, via: 'node', hops: 0, now: this.now() }, this.o.bag, this.o.ingestOptions);
        if (r.status === 'accepted') accepted++;
        this.o.onIngest?.(r);
      }
      let snap: string | undefined;
      if (m.snap instanceof Uint8Array) {
        const s = await this.o.bag.acceptSnapshot(m.snap, { trustedNodes: this.o.ingestOptions.trustedNodes, now: this.now() });
        snap = s.ok ? 'accepted' : s.reason;
      }
      const report: SyncReport = {
        at: this.now(),
        sent: events.length,
        acks: acks.length,
        out: out.length,
        accepted,
        rejected: Array.isArray(m.rejected) ? m.rejected : [],
        snap,
      };
      this.state.lastOkAt = report.at;
      this.state.lastError = undefined;
      this.state.lastReport = report;
      this.o.onState?.({ ...this.state });
      return report;
    } catch (e) {
      this.state.lastError = (e as Error).name === 'AbortError' ? 'brak odpowiedzi węzła' : (e as Error).message;
      this.o.onState?.({ ...this.state });
      throw e;
    } finally {
      if (t) clearTimeout(t);
    }
  }

  /** Automatyczny sync co `intervalMs`, bez kliknięcia. */
  start(): void {
    if (this.running) return;
    this.running = true;
    const tick = async () => {
      if (!this.running) return;
      try {
        await this.syncOnce();
      } catch {
        /* węzła nie ma w tej sieci: próbujemy dalej */
      }
      if (this.running) this.timer = setTimeout(tick, this.o.intervalMs ?? SYNC_INTERVAL_MS);
    };
    void tick();
  }

  stop(): void {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
  }
}
