// CBOR na łączu (MODEL_DANYCH.md, pkt 1). Podpisujemy bajty: `id` = SHA-256(body) z bajtów,
// które przyszły. Cudzego zdarzenia nigdy nie kodujemy ponownie: przechowujemy i wysyłamy `raw`.
import { decode, encode } from 'cborg';
import { toHex, fromHex, toBase64 } from './bytes.ts';
import { sha256, sign, publicKeyOf } from './crypto.ts';
import { FORMAT_VERSION, typeCode, typeName, findNonInteger, type Event, type EventType } from './events.ts';

/** Maks. rozmiar `Wire` przyjmowanego przez Ingest. */
export const MAX_WIRE = 1024;
/** Maks. rozmiar `Wire` zdarzeń dla LoRa i SMS. */
export const MAX_WIRE_LORA = 220;

export class DecodeError extends Error {}

/**
 * Koduje treść deterministycznie (RFC 8949 pkt 4.2.1: klucze posortowane bajtowo,
 * najkrótsze kodowanie liczb; cborg robi to domyślnie). Tylko dla własnych zdarzeń.
 */
export function encodeBody(o: { type: EventType; author: Uint8Array; ts: number; data: Record<string, unknown> }): Uint8Array {
  const nonInt = findNonInteger(o.data);
  if (nonInt) throw new Error(`liczba niecałkowita w ${nonInt} (W-K4)`);
  if (!Number.isSafeInteger(o.ts) || o.ts < 0) throw new Error('ts musi być liczbą całkowitą ≥ 0');
  if (o.author.length !== 32) throw new Error('autor musi mieć 32 B');
  return encode({ v: FORMAT_VERSION, t: typeCode(o.type), a: o.author, ts: o.ts, d: o.data });
}

export function encodeWire(body: Uint8Array, sig: Uint8Array): Uint8Array {
  return encode([body, sig]);
}

/** `id` = SHA-256 bajtów treści (32 B). */
export function idOf(body: Uint8Array): Uint8Array {
  return sha256(body);
}

/** Krótkie id: pierwsze 8 bajtów `id`. */
export function shortId(id: Uint8Array | string): Uint8Array {
  const b = typeof id === 'string' ? fromHex(id) : id;
  return b.slice(0, 8);
}

export function shortIdHex(id: Uint8Array | string): string {
  return typeof id === 'string' ? id.slice(0, 16).toLowerCase() : toHex(id.subarray(0, 8));
}

/** Rozdziela `Wire` na bajty treści i podpis, bez dekodowania treści. */
export function splitWire(raw: Uint8Array): { body: Uint8Array; sig: Uint8Array } {
  let outer: unknown;
  try {
    outer = decode(raw);
  } catch (e) {
    throw new DecodeError(`Wire nie jest CBOR: ${(e as Error).message}`);
  }
  if (!Array.isArray(outer) || outer.length !== 2) throw new DecodeError('Wire nie jest parą [body, sig]');
  const [body, sig] = outer;
  if (!(body instanceof Uint8Array)) throw new DecodeError('body nie jest bstr');
  if (!(sig instanceof Uint8Array) || sig.length !== 64) throw new DecodeError('sig nie jest bstr(64)');
  return { body: body.slice(), sig: sig.slice() };
}

/**
 * Dekoduje `Wire` do widoku `Event`. `raw` w wyniku to te same bajty, które przyszły.
 * Nie sprawdza podpisu ani kanoniczności (to robi `verify`).
 */
export function decodeWire(raw: Uint8Array): Event {
  const { body, sig } = splitWire(raw);
  let m: unknown;
  try {
    m = decode(body);
  } catch (e) {
    throw new DecodeError(`body nie jest CBOR: ${(e as Error).message}`);
  }
  if (typeof m !== 'object' || m === null || Array.isArray(m) || m instanceof Uint8Array)
    throw new DecodeError('body nie jest mapą');
  const b = m as Record<string, unknown>;
  for (const k of ['v', 't', 'a', 'ts', 'd']) if (b[k] === undefined) throw new DecodeError(`brak pola ${k}`);
  if (typeof b.v !== 'number' || !Number.isSafeInteger(b.v)) throw new DecodeError('v nie jest liczbą');
  if (typeof b.t !== 'number' || !Number.isSafeInteger(b.t) || b.t < 0) throw new DecodeError('t nie jest liczbą');
  if (!(b.a instanceof Uint8Array) || b.a.length !== 32) throw new DecodeError('a nie jest bstr(32)');
  if (typeof b.ts !== 'number' || !Number.isSafeInteger(b.ts) || b.ts < 0) throw new DecodeError('ts nie jest uint');
  const d = b.d;
  if (typeof d !== 'object' || d === null || Array.isArray(d) || d instanceof Uint8Array)
    throw new DecodeError('d nie jest mapą');
  return {
    id: toHex(idOf(body)),
    v: b.v as 1,
    t: b.t,
    type: typeName(b.t),
    author: toHex(b.a),
    ts: b.ts,
    data: d as Record<string, unknown>,
    sig: toHex(sig),
    raw,
  };
}

/** Tworzy i podpisuje nowe własne zdarzenie. */
export function createEvent(o: {
  secretKey: Uint8Array;
  type: EventType;
  ts: number;
  data: Record<string, unknown>;
  publicKey?: Uint8Array;
}): Event {
  const author = o.publicKey ?? publicKeyOf(o.secretKey);
  const body = encodeBody({ type: o.type, author, ts: o.ts, data: o.data });
  const id = idOf(body);
  const sig = sign(o.secretKey, id);
  return decodeWire(encodeWire(body, sig));
}

/** Widok JSON zdarzenia (Uint8Array → hex, raw → base64): logi, WebSocket, UI. */
export function eventToJson(e: Event): Record<string, unknown> {
  return {
    id: e.id,
    type: e.type,
    t: e.t,
    author: e.author,
    ts: e.ts,
    data: jsonSafe(e.data),
    sig: e.sig,
    raw: toBase64(e.raw),
  };
}

export function jsonSafe(x: unknown): unknown {
  if (x instanceof Uint8Array) return toHex(x);
  if (Array.isArray(x)) return x.map(jsonSafe);
  if (typeof x === 'bigint') return x.toString();
  if (x && typeof x === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(x)) o[k] = jsonSafe(v);
    return o;
  }
  return x;
}
