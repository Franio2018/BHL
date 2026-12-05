// Treść migawki (W-J1.6, MODEL_DANYCH.md, pkt 5).
import { describe, expect, it } from 'vitest';
import {
  createEvent, findAuthorKey, fromHex, generateKeyPair, SNAPSHOT_MAX, SNAPSHOT_MAX_INCIDENTS, SNAPSHOT_MAX_SOS,
  signSnapshot, snapshotContent, toHex, verifySnapshot, type Event, type KeyPair, type Pos,
} from '../src/index.ts';

const T0 = 1_800_000_000_000;
const NODE = generateKeyPair();
const SEED = generateKeyPair();
const trustedNodes = new Set([toHex(NODE.publicKey)]);
const seedAuthors = new Set([toHex(SEED.publicKey)]);
const ev = (k: KeyPair, type: Parameters<typeof createEvent>[0]['type'], ts: number, data: Record<string, unknown>): Event =>
  createEvent({ secretKey: k.secretKey, publicKey: k.publicKey, type, ts, data });
const at = (north: number, east: number, ts: number): Pos => ({ lat: 52_218_500 + Math.round(north / 0.11132), lon: 20_990_010 + Math.round(east / 0.0683), acc: 10, fixTs: ts });

function world(nIncidents: number, nSos: number) {
  const evs: Event[] = [];
  for (let p = 0; p < 6; p++) {
    evs.push(ev(SEED, 'POINT', T0 - 3_600_000, {
      name: `Schronienie nr ${p} przy ulicy z długą nazwą`, kind: 'shelter', pos: at(p * 500, 0, T0), capacity: 120, generator: p % 2 === 0,
      stock: { water: 600, food: 200, fuel: 80, meds: 40 }, people: 64,
    }));
  }
  const team = ev(SEED, 'TEAM', T0 - 3_600_000, { name: 'OSP Ekipa 1' });
  evs.push(team);
  const authors: KeyPair[] = [];
  for (let i = 0; i < nIncidents; i++) {
    const reps = [0, 1, 2].map(() => generateKeyPair());
    authors.push(...reps);
    reps.forEach((k, r) => evs.push(ev(k, 'HAZARD', T0 + i * 1000 + r, { category: 'collapse', pos: at(i * 400, r * 30, T0) })));
  }
  const sosAuthors: KeyPair[] = [];
  for (let i = 0; i < nSos; i++) {
    const k = generateKeyPair();
    sosAuthors.push(k);
    const s = ev(k, 'SOS', T0 + i * 1000, { pos: at(i * 300, 5000, T0), battery: 50 });
    evs.push(s, ev(NODE, 'ASSIGN', T0 + i * 1000 + 500, { ref: fromHex(s.id), team: fromHex(team.id.slice(0, 16)) }));
  }
  return { evs, authors, sosAuthors };
}

describe('snapshotContent()', () => {
  it('resident: punkty i incydenty, bez SOS i bez kluczy autorów; staff: z SOS, też bez kluczy', () => {
    const { evs, authors, sosAuthors } = world(3, 2);
    const keys = new Set([...authors, ...sosAuthors].map((k) => toHex(k.publicKey)));
    const r = snapshotContent(evs, 'resident', { trustedNodes, seedAuthors });
    expect(r.points).toHaveLength(6);
    expect(r.incidents).toHaveLength(3);
    expect(r.incidents[0]!.authors).toBe(3);
    expect(r.sos).toBeUndefined();
    expect(findAuthorKey(r, keys)).toBeNull();
    const s = snapshotContent(evs, 'staff', { trustedNodes, seedAuthors });
    expect(s.sos).toHaveLength(2);
    expect(s.sos![0]!.assigned?.teamName).toBe('OSP Ekipa 1');
    expect(findAuthorKey(s, keys)).toBeNull();
  });

  it('podpisana migawka po weryfikacji ma tę samą treść', () => {
    const { evs } = world(2, 1);
    const content = snapshotContent(evs, 'staff', { trustedNodes, seedAuthors });
    const raw = signSnapshot({ view: 'staff', ...content }, NODE, T0 + 60_000);
    const v = verifySnapshot(raw, { trustedNodes, now: T0 + 60_000 });
    expect(v.ok).toBe(true);
    if (v.ok) {
      expect(v.snapshot.incidents).toEqual(content.incidents);
      expect(v.snapshot.points).toEqual(content.points);
    }
  });

  it('limit 24 KB: najwięcej incydentów i SOS z 500 krótkimi id w acked (widok staff)', () => {
    const { evs } = world(SNAPSHOT_MAX_INCIDENTS + 10, SNAPSHOT_MAX_SOS + 10);
    const content = snapshotContent(evs, 'staff', { trustedNodes, seedAuthors });
    expect(content.incidents).toHaveLength(SNAPSHOT_MAX_INCIDENTS);
    expect(content.sos).toHaveLength(SNAPSHOT_MAX_SOS);
    const acked = Array.from({ length: 500 }, (_, i) => fromHex(i.toString(16).padStart(16, '0')));
    const raw = signSnapshot({ view: 'staff', ...content, acked }, NODE, T0);
    expect(raw.length).toBeLessThanOrEqual(SNAPSHOT_MAX);
  });

  it('przy nadmiarze zostają incydenty z rannymi, potem najnowsze', () => {
    const { evs } = world(5, 0);
    const oldest = evs.find((e) => e.type === 'HAZARD')!;
    evs.push(ev(generateKeyPair(), 'SURVEY', T0 + 99_000, { ref: fromHex(oldest.id), injured: true }));
    const r = snapshotContent(evs, 'resident', { trustedNodes, seedAuthors, maxIncidents: 2 });
    expect(r.incidents.map((i) => i.injured)).toEqual([true, false]);
    expect(r.incidents[0]!.id).toBe(oldest.id);
  });
});
