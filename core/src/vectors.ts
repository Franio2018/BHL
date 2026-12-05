// Konwencja JSON dla wektorów testowych (TS i Kotlin): bstr zapisujemy jako {"$bytes": "<hex>"}.
import { fromHex, toHex } from './bytes.ts';

export function dataToVectorJson(x: unknown): unknown {
  if (x instanceof Uint8Array) return { $bytes: toHex(x) };
  if (Array.isArray(x)) return x.map(dataToVectorJson);
  if (x && typeof x === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(x)) o[k] = dataToVectorJson(v);
    return o;
  }
  return x;
}

export function dataFromVectorJson(x: unknown): any {
  if (Array.isArray(x)) return x.map(dataFromVectorJson);
  if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    if (typeof o.$bytes === 'string' && Object.keys(o).length === 1) return fromHex(o.$bytes);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(o)) out[k] = dataFromVectorJson(v);
    return out;
  }
  return x;
}
