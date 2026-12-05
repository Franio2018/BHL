// Ramki sesji plotki (PROTOKOL_MESH.md, pkt 3). Jedna ramka = jedna mapa CBOR z polem "k".
// Zdarzenia jadą jako bstr z `raw` (Wire) dokładnie tak, jak przyszły: nie kodujemy ich ponownie.
import { decode, encode } from 'cborg';

export const PROTO = 1;
/** Najwyżej tyle krótkich id w ramce `have`. */
export const MAX_HAVE = 500;
/** Ramka `events` ≤ 30 KB; więcej = kilka ramek. */
export const MAX_EVENTS_FRAME = 30 * 1024;

export type Frame =
  | { k: 'hello'; proto: number; flags: number; bag: number; snaps: [Uint8Array, number][] }
  | { k: 'have'; ids: Uint8Array[] }
  | { k: 'want'; ids: Uint8Array[] }
  | { k: 'events'; items: [raw: Uint8Array, hops: number][] }
  | { k: 'snap'; raw: Uint8Array }
  | { k: 'bye' };

export function encodeFrame(f: Frame): Uint8Array {
  return encode(f);
}

export class FrameError extends Error {}

const isBytesList = (x: unknown): x is Uint8Array[] => Array.isArray(x) && x.every((i) => i instanceof Uint8Array);

export function decodeFrame(b: Uint8Array): Frame {
  let m: unknown;
  try {
    m = decode(b);
  } catch (e) {
    throw new FrameError(`ramka nie jest CBOR: ${(e as Error).message}`);
  }
  if (!m || typeof m !== 'object' || Array.isArray(m)) throw new FrameError('ramka nie jest mapą');
  const f = m as Record<string, unknown>;
  switch (f.k) {
    case 'hello':
      return {
        k: 'hello',
        proto: Number(f.proto) || 0,
        flags: Number(f.flags) || 0,
        bag: Number(f.bag) || 0,
        snaps: Array.isArray(f.snaps) ? (f.snaps as [Uint8Array, number][]) : [],
      };
    case 'have':
    case 'want':
      if (!isBytesList(f.ids)) throw new FrameError(`${f.k}: ids nie jest listą bstr`);
      return { k: f.k, ids: f.ids.filter((i) => i.length === 8) };
    case 'events': {
      if (!Array.isArray(f.items)) throw new FrameError('events: brak items');
      const items: [Uint8Array, number][] = [];
      for (const it of f.items)
        if (Array.isArray(it) && it[0] instanceof Uint8Array)
          items.push([it[0], Number.isSafeInteger(it[1]) && it[1] >= 0 ? it[1] : 0]);
      return { k: 'events', items };
    }
    case 'snap':
      if (!(f.raw instanceof Uint8Array)) throw new FrameError('snap: raw nie jest bstr');
      return { k: 'snap', raw: f.raw };
    case 'bye':
      return { k: 'bye' };
    default:
      throw new FrameError(`nieznany rodzaj ramki: ${String(f.k)}`);
  }
}

/** Dzieli zdarzenia na ramki `events` ≤ 30 KB (pojedyncze zdarzenie ma ≤ 1 KB). */
export function chunkEvents(items: [Uint8Array, number][], max = MAX_EVENTS_FRAME): [Uint8Array, number][][] {
  const out: [Uint8Array, number][][] = [];
  let cur: [Uint8Array, number][] = [];
  let size = 16;
  for (const it of items) {
    const s = it[0].length + 8;
    if (cur.length && size + s > max) {
      out.push(cur);
      cur = [];
      size = 16;
    }
    cur.push(it);
    size += s;
  }
  if (cur.length) out.push(cur);
  return out;
}
