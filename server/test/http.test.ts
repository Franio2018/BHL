import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { decode, encode } from 'cborg';
import WebSocket from 'ws';
import keys from '../../testvectors/keys.json' with { type: 'json' };
import { ackedIds, decodeSnapshot, createEvent, decodeWire, fromHex, keyPairFromSecret, shortIdHex, sosData, toHex } from '@iskra/core';
import { IskraNode } from '../src/node.ts';
import { createNodeServer } from '../src/http.ts';

const sk = (k: string) => fromHex((keys.keys as Record<string, string>)[k]!);
const team = createEvent({ secretKey: sk('residentB'), type: 'TEAM', ts: Date.now() - 1e6, data: { name: 'OSP Ekipa 1' } });
let node: IskraNode;
let server: Server;
let base: string;

beforeAll(async () => {
  node = await IskraNode.create({ dbPath: ':memory:', key: keyPairFromSecret(sk('node')), seed: [team.raw] });
  server = createNodeServer(node);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await new Promise((r) => server.close(r));
  node.shutdown();
});

const sync = async (events: unknown[]) => {
  const res = await fetch(`http://${base}/api/sync`, { method: 'POST', headers: { 'Content-Type': 'application/cbor' }, body: encode({ events }) });
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toBe('application/cbor');
  expect(res.headers.get('access-control-allow-origin')).toBe('*');
  return decode(new Uint8Array(await res.arrayBuffer())) as { node: Uint8Array; snap: Uint8Array; acks: Uint8Array[]; out: Uint8Array[]; rejected: [number, string][] };
};

describe('HTTP /api/sync (W-17.2, W-17.3)', () => {
  it('CBOR: torba → NODE_ACK, out, rejected', async () => {
    const sos = createEvent({ secretKey: sk('residentA'), type: 'SOS', ts: Date.now(), data: sosData({ battery: 50 }) });
    const r = await sync([[sos.raw, 0], new Uint8Array([1, 2, 3])]);
    expect(toHex(r.node)).toBe(node.publicKey);
    expect(r.acks.flatMap((a) => ackedIds(decodeWire(a)))).toEqual([shortIdHex(sos.id)]);
    expect(r.rejected).toEqual([[1, 'malformed']]);
    expect(Array.isArray(r.out)).toBe(true);
    expect(decodeSnapshot(r.snap).acked!.map(toHex)).toContain(shortIdHex(sos.id));
  });

  it('GET /api/snapshot: podpisana migawka w CBOR', async () => {
    const res = await fetch(`http://${base}/api/snapshot?view=staff`);
    expect(res.headers.get('content-type')).toBe('application/cbor');
    const s = decodeSnapshot(new Uint8Array(await res.arrayBuffer()));
    expect(s.view).toBe('staff');
    expect(s.node).toBe(node.publicKey);
  });

  it('preflight CORS dla WebView', async () => {
    const res = await fetch(`http://${base}/api/sync`, { method: 'OPTIONS' });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-headers')).toMatch(/Content-Type/);
  });

  it('zła treść → 400', async () => {
    const res = await fetch(`http://${base}/api/sync`, { method: 'POST', body: 'nie cbor{' });
    expect(res.status).toBe(400);
  });

  it('GET /api/status i /api/teams', async () => {
    const s = (await (await fetch(`http://${base}/api/status`)).json()) as { node: string };
    expect(s.node).toBe(node.publicKey);
    const t = await (await fetch(`http://${base}/api/teams`)).json();
    expect(t).toEqual([{ id: team.id, id8: shortIdHex(team.id), name: 'OSP Ekipa 1' }]);
  });
});

describe('WebSocket /ws (W-37.1)', () => {
  it('pełny dziennik na start, nowe zdarzenie w ≤ 2 s, assign przez WS', async () => {
    const ws = new WebSocket(`ws://${base}/ws`);
    const msgs: any[] = [];
    const waitFor = (pred: (m: any) => boolean, ms = 2000) =>
      new Promise<any>((resolve, reject) => {
        const found = msgs.find(pred);
        if (found) return resolve(found);
        const timer = setTimeout(() => reject(new Error('timeout')), ms);
        ws.on('message', (d) => {
          const m = JSON.parse(String(d));
          if (pred(m)) {
            clearTimeout(timer);
            resolve(m);
          }
        });
      });
    ws.on('message', (d) => msgs.push(JSON.parse(String(d))));
    const hello = await waitFor((m) => m.t === 'hello');
    expect(hello).toMatchObject({ node: node.publicKey, view: 'staff' });
    const full = await waitFor((m) => m.t === 'events' && m.full);
    expect(full.items.some((e: any) => e.type === 'TEAM')).toBe(true);

    const hz = createEvent({ secretKey: sk('residentB'), type: 'HAZARD', ts: Date.now(), data: { category: 'flood', noLocation: true } });
    const t0 = Date.now();
    const live = waitFor((m) => m.t === 'events' && !m.full && m.items.some((e: any) => e.id === hz.id));
    await sync([[hz.raw, 2]]);
    const got = await live;
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(got.items.find((e: any) => e.id === hz.id)).toMatchObject({ type: 'HAZARD', hops: 2, via: 'mesh', data: { category: 'flood' } });

    const ok = waitFor((m) => m.t === 'ok' && m.req === 7);
    ws.send(JSON.stringify({ t: 'assign', req: 7, ref: hz.id, team: shortIdHex(team.id) }));
    const { id } = await ok;
    const r = await sync([]);
    expect(r.out.map((x) => decodeWire(x).id)).toContain(id);
    ws.close();
  });
});
