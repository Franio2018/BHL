// Dziennik węzła w SQLite (node:sqlite). Dziennik tylko rośnie; `id` jako klucz główny odrzuca duplikaty.
import { DatabaseSync } from 'node:sqlite';
import {
  decodeWire, prioClass, shortIdHex, fromHex, toHex,
  type BagEntry, type IngestStore, type PrioClass, type EventType, type Via,
} from '@iskra/core';

export type StoredEvent = {
  id: string;
  raw: Uint8Array;
  type: EventType;
  author: string;
  ts: number;
  ref: string | null;
  receivedAt: number;
  via: Via;
  hops: number;
};

export type RejectRow = { at: number; reason: string; detail: string | null; raw: Uint8Array };

const u8 = (x: unknown) => new Uint8Array(x as Uint8Array);

export class Store implements IngestStore {
  readonly db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS events (
        id BLOB PRIMARY KEY, raw BLOB NOT NULL,
        type TEXT, author BLOB, ts INTEGER, ref BLOB,
        receivedAt INTEGER, via TEXT, hops INTEGER,
        seq INTEGER
      );
      CREATE INDEX IF NOT EXISTS events_type_ts ON events(type, ts);
      CREATE INDEX IF NOT EXISTS events_ref ON events(ref);
      CREATE INDEX IF NOT EXISTS events_author ON events(author, receivedAt);
      CREATE TABLE IF NOT EXISTS rejects (at INTEGER, reason TEXT, raw BLOB, detail TEXT);
      CREATE TABLE IF NOT EXISTS acks (id8 BLOB PRIMARY KEY, ack BLOB NOT NULL);
    `);
  }

  close(): void {
    this.db.close();
  }

  // ── IngestStore ──
  hasTombstone(): boolean {
    return false; // węzeł nie ma nagrobków: dziennik pamięta wszystko
  }

  get(id: string): Pick<BagEntry, 'hops' | 'prio' | 'type'> | undefined {
    const row = this.db.prepare('SELECT raw, hops FROM events WHERE id = ?').get(fromHex(id)) as { raw: Uint8Array; hops: number } | undefined;
    if (!row) return undefined;
    const e = decodeWire(u8(row.raw));
    return { hops: row.hops, type: e.type, prio: prioClass(e) as PrioClass };
  }

  updateHops(id: string, hops: number): void {
    this.db.prepare('UPDATE events SET hops = MIN(hops, ?) WHERE id = ?').run(hops, fromHex(id));
  }

  countRecent(author: string, since: number): { total: number; sos: number } {
    const r = this.db
      .prepare("SELECT COUNT(*) AS total, SUM(type = 'SOS') AS sos FROM events WHERE author = ? AND receivedAt >= ?")
      .get(fromHex(author), since) as { total: number; sos: number | null };
    return { total: Number(r.total), sos: Number(r.sos ?? 0) };
  }

  put(e: BagEntry): void {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO events (id, raw, type, author, ts, ref, receivedAt, via, hops, seq)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM events))`,
      )
      .run(fromHex(e.id), e.raw, e.type, fromHex(e.author), e.ts, e.ref ? fromHex(e.ref) : null, e.receivedAt, e.via, e.hops);
  }

  // ── reszta ──
  private row(r: Record<string, unknown>): StoredEvent {
    return {
      id: toHex(u8(r.id)),
      raw: u8(r.raw),
      type: r.type as EventType,
      author: toHex(u8(r.author)),
      ts: Number(r.ts),
      ref: r.ref ? toHex(u8(r.ref)) : null,
      receivedAt: Number(r.receivedAt),
      via: r.via as Via,
      hops: Number(r.hops),
    };
  }

  getEvent(id: string): StoredEvent | undefined {
    const r = this.db.prepare('SELECT * FROM events WHERE id = ?').get(fromHex(id)) as Record<string, unknown> | undefined;
    return r ? this.row(r) : undefined;
  }

  /** Zdarzenia w kolejności zapisu (seq). */
  all(): StoredEvent[] {
    return (this.db.prepare('SELECT * FROM events ORDER BY seq').all() as Record<string, unknown>[]).map((r) => this.row(r));
  }

  byType(type: EventType, sinceTs = 0): StoredEvent[] {
    return (this.db.prepare('SELECT * FROM events WHERE type = ? AND ts >= ? ORDER BY ts, id').all(type, sinceTs) as Record<string, unknown>[]).map((r) =>
      this.row(r),
    );
  }

  /** Szuka zdarzenia po krótkim id (hex 16). */
  findById8(id8: string, type?: EventType): StoredEvent | undefined {
    const lo = fromHex(id8.padEnd(64, '0'));
    const hi = fromHex(id8.padEnd(64, 'f'));
    const sql = type
      ? 'SELECT * FROM events WHERE id BETWEEN ? AND ? AND type = ? LIMIT 1'
      : 'SELECT * FROM events WHERE id BETWEEN ? AND ? LIMIT 1';
    const r = (type ? this.db.prepare(sql).get(lo, hi, type) : this.db.prepare(sql).get(lo, hi)) as Record<string, unknown> | undefined;
    return r ? this.row(r) : undefined;
  }

  count(): number {
    return Number((this.db.prepare('SELECT COUNT(*) AS n FROM events').get() as { n: number }).n);
  }

  // ── potwierdzenia: acks(id8 → raw NODE_ACK) ──
  ackFor(id8: string): Uint8Array | undefined {
    const r = this.db.prepare('SELECT ack FROM acks WHERE id8 = ?').get(fromHex(id8)) as { ack: Uint8Array } | undefined;
    return r ? u8(r.ack) : undefined;
  }

  saveAck(id8s: string[], ackRaw: Uint8Array): void {
    const st = this.db.prepare('INSERT OR IGNORE INTO acks (id8, ack) VALUES (?, ?)');
    for (const x of id8s) st.run(fromHex(x), ackRaw);
  }

  /** Krótkie id ostatnio potwierdzonych zdarzeń (najnowsze najpierw), do `acked` w migawce. */
  recentAcked(limit: number): Uint8Array[] {
    return (this.db.prepare('SELECT id8 FROM acks ORDER BY rowid DESC LIMIT ?').all(limit) as { id8: Uint8Array }[]).map((r) => u8(r.id8));
  }

  // ── rejestr fałszywek ──
  addReject(at: number, reason: string, raw: Uint8Array, detail?: string): void {
    this.db.prepare('INSERT INTO rejects (at, reason, raw, detail) VALUES (?, ?, ?, ?)').run(at, reason, raw, detail ?? null);
  }

  rejects(limit = 100): RejectRow[] {
    return (this.db.prepare('SELECT at, reason, detail, raw FROM rejects ORDER BY rowid DESC LIMIT ?').all(limit) as Record<string, unknown>[]).map(
      (r) => ({ at: Number(r.at), reason: String(r.reason), detail: (r.detail as string | null) ?? null, raw: u8(r.raw) }),
    );
  }

  rejectStats(): Record<string, number> {
    const rows = this.db.prepare('SELECT reason, COUNT(*) AS n FROM rejects GROUP BY reason').all() as { reason: string; n: number }[];
    return Object.fromEntries(rows.map((r) => [r.reason, Number(r.n)]));
  }

  static id8(id: string): string {
    return shortIdHex(id);
  }
}
