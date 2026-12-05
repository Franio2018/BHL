// HTTP i WebSocket węzła. Zwykłe HTTP w sieci lokalnej (bez certyfikatów), port 5080.
//   POST /api/sync   CBOR  {events: [[raw, hops, via?], …]} → {node, now, acks, out, rejected, snap}
//   POST /api/assign JSON  {ref, team, also?} → {id}
//   POST /api/close  JSON  {ref} → {id}   CLOSE {resolved} podpisany przez węzeł
//   GET  /api/status | /api/events | /api/rejects | /api/teams   JSON
//   GET  /api/snapshot?view=resident|staff   CBOR: podpisana migawka
//   WS   /ws         dashboard sztabu (zob. server/README.md)
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { decode, encode } from 'cborg';
import { WebSocketServer, type WebSocket } from 'ws';
import type { Via } from '@iskra/core';
import type { IskraNode, NodeListener, SyncItem } from './node.ts';

export const MAX_BODY = 2 * 1024 * 1024;
const VIAS: Via[] = ['mesh', 'node', 'lora', 'sms', 'beacon'];

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function readBody(req: IncomingMessage): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new HttpError(413, 'za duże'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))));
    req.on('error', reject);
  });
}

function send(res: ServerResponse, status: number, body: Uint8Array | string, type: string): void {
  res.writeHead(status, { ...CORS, 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}
const json = (res: ServerResponse, status: number, o: unknown) => send(res, status, JSON.stringify(o), 'application/json; charset=utf-8');

/** Rozkłada prośbę /api/sync. Akceptuje {events: [[raw, hops, via?] | raw, …]}. */
export function parseSyncRequest(body: Uint8Array): SyncItem[] {
  let m: unknown;
  try {
    m = decode(body);
  } catch {
    throw new HttpError(400, 'treść nie jest CBOR');
  }
  const events = (m as { events?: unknown })?.events;
  if (!Array.isArray(events)) throw new HttpError(400, 'brak pola events');
  return events.map((it): SyncItem => {
    if (it instanceof Uint8Array) return { raw: it };
    if (Array.isArray(it) && it[0] instanceof Uint8Array) {
      const hops = Number.isSafeInteger(it[1]) && it[1] >= 0 ? (it[1] as number) : 0;
      const via = VIAS.includes(it[2]) ? (it[2] as Via) : undefined;
      return { raw: it[0], hops, via };
    }
    throw new HttpError(400, 'zły element events');
  });
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.apk': 'application/vnd.android.package-archive',
};

export function createNodeServer(node: IskraNode, o: { staticDir?: string } = {}): Server {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://x');
      if (req.method === 'OPTIONS') {
        res.writeHead(204, CORS);
        res.end();
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/sync') {
        const items = parseSyncRequest(await readBody(req));
        const r = await node.sync(items);
        send(res, 200, encode({ node: node.key.publicKey, now: Date.now(), acks: r.acks, out: r.out, rejected: r.rejected, ...(r.snap ? { snap: r.snap } : {}) }), 'application/cbor');
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/assign') {
        const b = JSON.parse(new TextDecoder().decode(await readBody(req)));
        const e = await node.assign({ ref: String(b.ref), team: String(b.team), also: Array.isArray(b.also) ? b.also.map(String) : undefined });
        json(res, 200, { id: e.id });
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/close') {
        const b = JSON.parse(new TextDecoder().decode(await readBody(req)));
        const e = await node.close({ ref: String(b.ref) });
        json(res, 200, { id: e.id });
        return;
      }
      if (req.method === 'GET') {
        if (url.pathname === '/api/status') return json(res, 200, node.status());
        if (url.pathname === '/api/events') return json(res, 200, node.eventsJson());
        if (url.pathname === '/api/rejects') return json(res, 200, node.rejectsJson());
        if (url.pathname === '/api/teams') return json(res, 200, node.teams());
        if (url.pathname === '/api/snapshot') {
          const view = url.searchParams.get('view') === 'staff' ? 'staff' : 'resident';
          return send(res, 200, node.snapshot(view), 'application/cbor');
        }
        if (o.staticDir && serveStatic(o.staticDir, url.pathname, res)) return;
        if (url.pathname === '/') return send(res, 200, `ISKRA: węzeł ${node.publicKey}\n`, 'text/plain; charset=utf-8');
      }
      json(res, 404, { error: 'nie ma' });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 400;
      json(res, status, { error: (e as Error).message });
    }
  });

  attachWs(server, node);
  return server;
}

function serveStatic(dir: string, path: string, res: ServerResponse): boolean {
  const rel = normalize(decodeURIComponent(path)).replace(/^([\\/]|\.\.)+/, '');
  let file = join(dir, rel);
  if (!file.startsWith(normalize(dir))) return false;
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) return false;
  send(res, 200, readFileSync(file), MIME[extname(file)] ?? 'application/octet-stream');
  return true;
}

/**
 * WebSocket /ws dla dashboardu. Serwer → klient:
 *   {t:'hello', node, view:'staff', now}
 *   {t:'events', full:true|false, items:[EventJson & {via, hops, receivedAt}]}
 *   {t:'stats', events, rejected, rejectsByReason}
 *   {t:'reject', at, reason, detail?}
 *   {t:'ok', req, id} | {t:'error', req, message}
 * Klient → serwer:
 *   {t:'assign', req?, ref, team, also?}
 *   {t:'close', req?, ref}
 */
export function attachWs(server: Server, node: IskraNode): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' });
  const sendTo = (ws: WebSocket, m: unknown) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(m));
  const broadcast = (m: unknown) => wss.clients.forEach((c) => sendTo(c, m));

  node.on((m: NodeListener) => {
    if (m.kind === 'events') broadcast({ t: 'events', full: false, items: m.items });
    else broadcast({ t: 'reject', at: m.at, reason: m.reason, detail: m.detail });
    broadcast({ t: 'stats', ...node.status() });
  });

  wss.on('connection', (ws) => {
    sendTo(ws, { t: 'hello', node: node.publicKey, view: 'staff', now: Date.now() });
    sendTo(ws, { t: 'events', full: true, items: node.eventsJson() });
    sendTo(ws, { t: 'stats', ...node.status() });
    ws.on('message', async (data) => {
      let m: { t?: string; req?: unknown; ref?: unknown; team?: unknown; also?: unknown };
      try {
        m = JSON.parse(String(data));
      } catch {
        return sendTo(ws, { t: 'error', message: 'zły JSON' });
      }
      if (m.t === 'assign') {
        try {
          const e = await node.assign({ ref: String(m.ref), team: String(m.team), also: Array.isArray(m.also) ? m.also.map(String) : undefined });
          sendTo(ws, { t: 'ok', req: m.req, id: e.id });
        } catch (e) {
          sendTo(ws, { t: 'error', req: m.req, message: (e as Error).message });
        }
      } else if (m.t === 'close') {
        try {
          const e = await node.close({ ref: String(m.ref) });
          sendTo(ws, { t: 'ok', req: m.req, id: e.id });
        } catch (e) {
          sendTo(ws, { t: 'error', req: m.req, message: (e as Error).message });
        }
      } else sendTo(ws, { t: 'error', req: m.req, message: `nieznane polecenie ${m.t}` });
    });
  });
  return wss;
}

