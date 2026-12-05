// Podpisana migawka (MODEL_DANYCH.md, pkt 5). Treść (points, incidents, sos) liczy `snapshot()`
// z core/src/state (A3); tu jest tylko koperta: kodowanie, podpis węzła, weryfikacja, „najnowsza wygrywa”.
//   SignedSnapshot = CBOR [ body: bstr, sig: bstr(64) ]
//   body = { node: bstr32, gen: uint, view, points, incidents, sos?, acked? }
//   sig  = Ed25519.sign(kluczWęzła, SHA-256(body))
import { decode, encode } from 'cborg';
import { fromHex, toHex } from './bytes.ts';
import { sha256, sign, verifySignature, type KeyPair } from './crypto.ts';
import { DecodeError } from './codec.ts';

/** Limit migawki: mieści się w jednej ramce Nearby. */
export const SNAPSHOT_MAX = 24 * 1024;
/** Najwyżej tyle krótkich id w `acked`. */
export const SNAPSHOT_MAX_ACKED = 500;

export type SnapshotView = 'resident' | 'staff';

export type SnapshotContent = {
  view: SnapshotView;
  points: unknown[];
  incidents: unknown[];
  sos?: unknown[]; // tylko widok `staff`
  acked?: Uint8Array[]; // krótkie id (8 B) ostatnio przyjętych zdarzeń
};

export type SignedSnapshot = SnapshotContent & {
  node: string; // hex 64
  gen: number;
  id: string; // hex SHA-256(body)
  raw: Uint8Array;
};

export class SnapshotTooLarge extends Error {}

export function signSnapshot(content: SnapshotContent, key: KeyPair, gen: number): Uint8Array {
  if (content.view !== 'resident' && content.view !== 'staff') throw new Error('zły widok migawki');
  if (content.view === 'resident' && content.sos !== undefined) throw new Error('widok resident nie zawiera listy SOS');
  if (!Number.isSafeInteger(gen) || gen < 0) throw new Error('gen musi być liczbą całkowitą ≥ 0');
  const acked = content.acked ?? [];
  if (acked.length > SNAPSHOT_MAX_ACKED) throw new Error(`acked ma ponad ${SNAPSHOT_MAX_ACKED} id`);
  if (acked.some((x) => !(x instanceof Uint8Array) || x.length !== 8)) throw new Error('acked: krótkie id po 8 B');
  const body: Record<string, unknown> = {
    node: key.publicKey,
    gen,
    view: content.view,
    points: content.points,
    incidents: content.incidents,
  };
  if (content.sos !== undefined) body.sos = content.sos;
  if (acked.length) body.acked = acked;
  const bodyBytes = encode(body);
  const raw = encode([bodyBytes, sign(key.secretKey, sha256(bodyBytes))]);
  if (raw.length > SNAPSHOT_MAX) throw new SnapshotTooLarge(`migawka ma ${raw.length} B (limit ${SNAPSHOT_MAX})`);
  return raw;
}

/** Dekoduje kopertę migawki bez sprawdzania podpisu. */
export function decodeSnapshot(raw: Uint8Array): SignedSnapshot & { sig: Uint8Array; body: Uint8Array } {
  let outer: unknown;
  try {
    outer = decode(raw);
  } catch (e) {
    throw new DecodeError(`migawka nie jest CBOR: ${(e as Error).message}`);
  }
  if (!Array.isArray(outer) || outer.length !== 2 || !(outer[0] instanceof Uint8Array) || !(outer[1] instanceof Uint8Array) || outer[1].length !== 64)
    throw new DecodeError('migawka nie jest parą [body, sig(64)]');
  const body = outer[0].slice();
  let m: Record<string, unknown>;
  try {
    m = decode(body) as Record<string, unknown>;
  } catch (e) {
    throw new DecodeError(`body migawki nie jest CBOR: ${(e as Error).message}`);
  }
  if (typeof m !== 'object' || m === null || Array.isArray(m)) throw new DecodeError('body migawki nie jest mapą');
  if (!(m.node instanceof Uint8Array) || m.node.length !== 32) throw new DecodeError('brak node');
  if (typeof m.gen !== 'number' || !Number.isSafeInteger(m.gen)) throw new DecodeError('brak gen');
  if (m.view !== 'resident' && m.view !== 'staff') throw new DecodeError('zły view');
  if (!Array.isArray(m.points) || !Array.isArray(m.incidents)) throw new DecodeError('brak points/incidents');
  const acked = m.acked === undefined ? undefined : m.acked;
  if (acked !== undefined && (!Array.isArray(acked) || acked.some((x) => !(x instanceof Uint8Array) || x.length !== 8)))
    throw new DecodeError('złe acked');
  return {
    node: toHex(m.node),
    gen: m.gen,
    view: m.view,
    points: m.points,
    incidents: m.incidents,
    ...(m.sos !== undefined ? { sos: m.sos as unknown[] } : {}),
    ...(acked ? { acked: acked as Uint8Array[] } : {}),
    id: toHex(sha256(body)),
    raw,
    sig: outer[1].slice(),
    body,
  };
}

export type SnapshotRejectReason = 'too_large' | 'malformed' | 'bad_signature' | 'untrusted_node' | 'future_gen' | 'stale';

export type SnapshotVerifyResult = { ok: true; snapshot: SignedSnapshot } | { ok: false; reason: SnapshotRejectReason; detail?: string };

/**
 * Weryfikacja migawki: rozmiar, koperta, zaufany węzeł, podpis, `gen` najwyżej 5 min w przyszłości,
 * a jeśli podano `currentGen` (najnowsza znana migawka tego węzła), tylko nowsza.
 */
export function verifySnapshot(
  raw: Uint8Array,
  o: { trustedNodes: ReadonlySet<string>; now: number; currentGen?: number },
): SnapshotVerifyResult {
  if (raw.length > SNAPSHOT_MAX) return { ok: false, reason: 'too_large', detail: `${raw.length} B` };
  let s: ReturnType<typeof decodeSnapshot>;
  try {
    s = decodeSnapshot(raw);
  } catch (e) {
    if (e instanceof DecodeError) return { ok: false, reason: 'malformed', detail: e.message };
    throw e;
  }
  if (!o.trustedNodes.has(s.node)) return { ok: false, reason: 'untrusted_node' };
  if (!verifySignature(s.sig, sha256(s.body), fromHex(s.node)))
    return { ok: false, reason: 'bad_signature' };
  if (s.gen > o.now + 5 * 60_000) return { ok: false, reason: 'future_gen' };
  if (o.currentGen !== undefined && s.gen <= o.currentGen) return { ok: false, reason: 'stale' };
  const { sig: _sig, body: _body, ...snapshot } = s;
  return { ok: true, snapshot };
}

/**
 * Widok `resident` płynie przez mesh do wszystkich, więc nie może zawierać kluczy autorów SOS (W-17.6).
 * Zwraca ścieżkę do pierwszego znalezionego klucza (hex albo bajty) albo null.
 */
export function findAuthorKey(content: unknown, authors: ReadonlySet<string>, path = 'migawka'): string | null {
  if (authors.size === 0) return null;
  if (typeof content === 'string') {
    const low = content.toLowerCase();
    for (const a of authors) if (low.includes(a)) return path;
    return null;
  }
  if (content instanceof Uint8Array) return content.length === 32 && authors.has(toHex(content)) ? path : null;
  if (Array.isArray(content)) {
    for (let i = 0; i < content.length; i++) {
      const p = findAuthorKey(content[i], authors, `${path}[${i}]`);
      if (p) return p;
    }
    return null;
  }
  if (content && typeof content === 'object') {
    for (const [k, v] of Object.entries(content)) {
      const p = findAuthorKey(v, authors, `${path}.${k}`);
      if (p) return p;
    }
  }
  return null;
}
