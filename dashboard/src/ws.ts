// Połączenie z węzłem: WebSocket `/ws` (kontrakt A1 ↔ A3, server/README.md). Samo się wznawia.
import { useEffect, useRef, useState } from 'react';
import { addItems, emptyLog, type Log, type NodeEventJson, type RejectJson } from './model.ts';

export type Stats = { events: number; rejected: number; rejectsByReason: Record<string, number> };

type ServerMsg =
  | { t: 'hello'; node: string; now: number }
  | { t: 'events'; full: boolean; items: NodeEventJson[] }
  | ({ t: 'stats' } & Stats)
  | { t: 'reject'; at: number; reason: string; detail?: string }
  | { t: 'ok'; req?: number; id: string }
  | { t: 'error'; req?: number; message: string };

/** Adres węzła: `?node=host:port`, a domyślnie ten sam host (build serwowany przez węzeł) albo :5080 w dev. */
function nodeHost(): string {
  const q = new URLSearchParams(location.search).get('node');
  return q ?? (import.meta.env.DEV ? `${location.hostname}:5080` : location.host);
}

export function wsUrl(): string {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${nodeHost()}/ws`;
}

/** Odrzucone fałszywki z rejestru węzła (`GET /api/rejects`, najnowsze 100). Pobierane tylko na żądanie. */
export async function fetchRejects(): Promise<RejectJson[]> {
  const r = await fetch(`${location.protocol}//${nodeHost()}/api/rejects`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()) as RejectJson[];
}

export function useNode() {
  const [log, setLog] = useState<Log>(emptyLog);
  const [node, setNode] = useState<string>();
  const [stats, setStats] = useState<Stats>();
  const [online, setOnline] = useState(false);
  const [error, setError] = useState<string>();
  const ws = useRef<WebSocket | null>(null);
  const req = useRef(0);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const connect = () => {
      const s = new WebSocket(wsUrl());
      ws.current = s;
      s.onopen = () => setOnline(true);
      s.onclose = () => {
        setOnline(false);
        if (!stop) timer = setTimeout(connect, 2_000);
      };
      s.onmessage = (m) => {
        const msg = JSON.parse(String(m.data)) as ServerMsg;
        if (msg.t === 'hello') setNode(msg.node);
        else if (msg.t === 'events') setLog((l) => addItems(l, msg.items, msg.full));
        else if (msg.t === 'stats') setStats({ events: msg.events, rejected: msg.rejected, rejectsByReason: msg.rejectsByReason });
        else if (msg.t === 'error') setError(msg.message);
      };
    };
    connect();
    return () => {
      stop = true;
      clearTimeout(timer);
      ws.current?.close();
    };
  }, []);

  const send = (m: Record<string, unknown>) => {
    setError(undefined);
    ws.current?.send(JSON.stringify({ ...m, req: ++req.current }));
  };

  return {
    log,
    node,
    stats,
    online,
    error,
    /** „Wyślij pomoc”: węzeł tworzy ASSIGN swoim kluczem (W-38.1, W-38.2). */
    assign: (ref: string, team: string, also: string[]) => send({ t: 'assign', ref, team, also }),
    /** Zamknij: węzeł podpisuje CLOSE {ref, resolved} swoim kluczem, jedno na zgłoszenie (W-37.6). */
    close: (refs: string[]) => refs.forEach((ref) => send({ t: 'close', ref })),
  };
}
