// Weryfikacja zdarzenia (MODEL_DANYCH.md, „Weryfikacja przy każdym przyjęciu”).
import { fromHex } from './bytes.ts';
import { DecodeError, MAX_WIRE, decodeWire, splitWire } from './codec.ts';
import { verifySignature } from './crypto.ts';
import { FORMAT_VERSION, validateData, type Event } from './events.ts';

/** Maks. przesunięcie `ts` w przyszłość względem zegara odbiorcy. */
export const MAX_FUTURE_MS = 5 * 60_000;

export type RejectReason =
  | 'too_large'
  | 'malformed'
  | 'unknown_version'
  | 'bad_signature'
  | 'future_ts'
  | 'untrusted_node'
  | 'rate_limit'
  | 'bad_schema';

/** Etykiety po polsku (dashboard, ekran diagnostyczny). */
export const REJECT_LABELS: Record<RejectReason, string> = {
  too_large: 'za duże',
  malformed: 'nieczytelne',
  unknown_version: 'nieznana wersja',
  bad_signature: 'zły podpis',
  future_ts: 'czas z przyszłości',
  untrusted_node: 'niezaufany węzeł',
  rate_limit: 'limit autora',
  bad_schema: 'złe dane',
};

export type VerifyResult = { ok: true; event: Event } | { ok: false; reason: RejectReason; detail?: string; event?: Event };

/** Dekodowanie z kontrolą rozmiaru i wymaganych pól. */
export function parseWire(raw: Uint8Array): VerifyResult {
  if (raw.length > MAX_WIRE) return { ok: false, reason: 'too_large', detail: `${raw.length} B` };
  try {
    return { ok: true, event: decodeWire(raw) };
  } catch (e) {
    if (e instanceof DecodeError) return { ok: false, reason: 'malformed', detail: e.message };
    throw e;
  }
}

/** Wersja, podpis i czas już zdekodowanego zdarzenia. `strict` = schemat `d` (węzeł). */
export function verifyEvent(event: Event, now: number, o: { strict?: boolean } = {}): VerifyResult {
  if (event.v !== FORMAT_VERSION) return { ok: false, reason: 'unknown_version', event };
  const { sig } = splitWire(event.raw);
  if (!verifySignature(sig, fromHex(event.id), fromHex(event.author)))
    return { ok: false, reason: 'bad_signature', event };
  if (event.ts > now + MAX_FUTURE_MS) return { ok: false, reason: 'future_ts', event };
  if (o.strict) {
    const err = validateData(event.type, event.data);
    if (err) return { ok: false, reason: 'bad_schema', detail: err, event };
  }
  return { ok: true, event };
}

/** Pełna weryfikacja surowych bajtów (bez zaufania i limitów: to robi Ingest). */
export function verify(raw: Uint8Array, now: number, o: { strict?: boolean } = {}): VerifyResult {
  const p = parseWire(raw);
  return p.ok ? verifyEvent(p.event, now, o) : p;
}
