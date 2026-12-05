// `POST /api/sync` po HTTP + CBOR (server/README.md). Używa tego atrapa; w DEMO to samo robi A2 (W-17.1).
import { decode, encode } from 'cborg';
import type { SyncItem, SyncReply, SyncTransport } from './fake-mesh.ts';

export function httpTransport(baseUrl: string, timeoutMs = 8_000): SyncTransport {
  return async (items: SyncItem[]): Promise<SyncReply> => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/cbor' },
        body: encode({ events: items }),
        signal: ctl.signal,
      });
      if (!res.ok) throw new Error(`węzeł: HTTP ${res.status}`);
      const m = decode(new Uint8Array(await res.arrayBuffer())) as { acks?: Uint8Array[]; out?: Uint8Array[]; snap?: Uint8Array };
      return { acks: m.acks ?? [], out: m.out ?? [], ...(m.snap ? { snap: m.snap } : {}) };
    } finally {
      clearTimeout(t);
    }
  };
}
