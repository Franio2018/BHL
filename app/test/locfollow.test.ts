import { describe, expect, it } from 'vitest';
import {
  createEvent, fromHex, generateKeyPair, hazardData, incidents, sosData, sosList, toPos, type Event, type KeyPair,
} from '@iskra/core';
import type { BagItem, Fix } from '../src/api/mesh.ts';
import { HAZARD_FIX_WINDOW, MAX_FIX_AGE, locationFollowUps } from '../src/locfollow.ts';

const T = 1_800_000_000_000;
const ME = generateKeyPair();
const OTHER = generateKeyPair();
const trustedNodes = new Set<string>();

const ev = (k: KeyPair, type: Parameters<typeof createEvent>[0]['type'], ts: number, data: Record<string, unknown>): Event =>
  createEvent({ secretKey: k.secretKey, publicKey: k.publicKey, type, ts, data });
const item = (event: Event, own = true, extra: Partial<BagItem> = {}): BagItem => ({ event, hops: 0, via: own ? 'self' : 'mesh', own, ...extra });
const fixAt = (ts: number): Fix => ({ lat: 52.2185, lon: 20.99, accuracy: 12, ts });

const sosNoLoc = (k = ME, ts = T) => ev(k, 'SOS', ts, sosData({ battery: 50 }));
const hazardNoLoc = (k = ME, ts = T) => ev(k, 'HAZARD', ts, hazardData({ category: 'fire' }));
const update = (ref: Event, ts: number, k = ME) =>
  ev(k, 'LOCATION_UPDATE', ts, { ref: fromHex(ref.id), pos: toPos(52.2185, 20.99, 12, ts) });

describe('dosyłanie pozycji po fakcie (W-05.4)', () => {
  it('własne SOS bez pozycji dostaje LOCATION_UPDATE, gdy jest świeży fix', () => {
    const s = sosNoLoc();
    expect(locationFollowUps([item(s)], fixAt(T + 60_000), T + 60_000)).toEqual([s.id]);
  });

  it('bez fixu albo ze starym fixem nic nie wychodzi', () => {
    const s = sosNoLoc();
    expect(locationFollowUps([item(s)], undefined, T + 1_000)).toEqual([]);
    expect(locationFollowUps([item(s)], fixAt(T), T + MAX_FIX_AGE + 1)).toEqual([]);
  });

  it('zgłoszenie z pozycją, cudze zgłoszenie i trwające „Cofnij” są pomijane', () => {
    const withPos = ev(ME, 'SOS', T, sosData({ pos: toPos(52.2, 21, 10, T) }));
    const foreign = sosNoLoc(OTHER);
    const held = sosNoLoc(ME, T + 1);
    const bag = [item(withPos), item(foreign, false), item(held, true, { holdUntil: T + 5_000 })];
    expect(locationFollowUps(bag, fixAt(T + 2_000), T + 2_000)).toEqual([]);
    // po „Cofnij” zgłoszenie już może dostać pozycję
    expect(locationFollowUps(bag, fixAt(T + 6_000), T + 6_000)).toEqual([held.id]);
  });

  it('najwyżej jedno uzupełnienie na zgłoszenie; zamknięte nie dostaje pozycji', () => {
    const s = sosNoLoc();
    const h = hazardNoLoc(ME, T + 1);
    const close = ev(ME, 'CLOSE', T + 2_000, { ref: fromHex(h.id), reason: 'mistake' });
    const bag = [item(s), item(update(s, T + 1_000)), item(h), item(close)];
    expect(locationFollowUps(bag, fixAt(T + 3_000), T + 3_000)).toEqual([]);
  });

  it('zagrożenie dostaje fix tylko krótko po zgłoszeniu; SOS zawsze, póki otwarte', () => {
    const s = sosNoLoc();
    const h = hazardNoLoc();
    const late = T + HAZARD_FIX_WINDOW + 1;
    expect(locationFollowUps([item(s), item(h)], fixAt(T + HAZARD_FIX_WINDOW), T + HAZARD_FIX_WINDOW).sort()).toEqual([s.id, h.id].sort());
    expect(locationFollowUps([item(s), item(h)], fixAt(late), late)).toEqual([s.id]);
  });

  it('sztab widzi dosłaną pozycję, a Wire mieści się w 220 B (LoRa / SMS)', () => {
    const s = sosNoLoc();
    const h = hazardNoLoc();
    expect(sosList([s], { trustedNodes })[0]!.pos).toBeUndefined();
    const us = update(s, T + 30_000);
    const uh = update(h, T + 30_000);
    expect(sosList([s, us], { trustedNodes })[0]!.pos).toBeDefined();
    expect(incidents([h, uh], { trustedNodes })[0]!.pos).toBeDefined();
    expect(us.raw.length).toBeLessThanOrEqual(220);
  });
});
