// merge(migawki, torba) (W-12.3, LOGIKA.md, pkt 7).
import { describe, expect, it } from 'vitest';
import {
  createEvent, decodeSnapshot, fromHex, generateKeyPair, merge, signSnapshot, snapshotContent, toHex,
  type Event, type KeyPair, type Pos,
} from '../src/index.ts';

const T0 = 1_800_000_000_000;
const MIN = 60_000;
const NODE = generateKeyPair();
const SEED = generateKeyPair();
const [A, B, C] = [generateKeyPair(), generateKeyPair(), generateKeyPair()];
const trustedNodes = new Set([toHex(NODE.publicKey)]);
const seedAuthors = new Set([toHex(SEED.publicKey)]);
const ev = (k: KeyPair, type: Parameters<typeof createEvent>[0]['type'], ts: number, data: Record<string, unknown>): Event =>
  createEvent({ secretKey: k.secretKey, publicKey: k.publicKey, type, ts, data });
const at = (m: number, ts: number): Pos => ({ lat: 52_218_500 + Math.round(m / 0.11132), lon: 20_990_010, acc: 10, fixTs: ts });
const hazard = (k: KeyPair, category: string, m: number, ts: number) => ev(k, 'HAZARD', ts, { category, pos: at(m, ts) });

const team = ev(SEED, 'TEAM', T0 - 3_600_000, { name: 'OSP Ekipa 1' });
const point = ev(SEED, 'POINT', T0 - 3_600_000, {
  name: 'Schronienie', kind: 'shelter', pos: at(1000, T0), capacity: 100, generator: false, stock: { water: 300, food: 100, fuel: 0, meds: 0 }, people: 10,
});
const seed = [team, point];

/** Migawka węzła z jego dziennika, tak jak liczy ją węzeł (resident, przez mesh). */
function snap(nodeLog: Event[], gen: number, acked: Event[] = []) {
  const content = snapshotContent([...seed, ...nodeLog], 'resident', { trustedNodes, seedAuthors });
  return decodeSnapshot(signSnapshot({ view: 'resident', ...content, acked: acked.map((e) => fromHex(e.id.slice(0, 16))) }, NODE, gen));
}

describe('merge(migawki, torba) (W-12.3)', () => {
  it('bez migawki: to samo co incidents() i points() na torbie', () => {
    const h = hazard(A, 'fire', 0, T0);
    const s = merge([], [...seed, h], { trustedNodes, seedAuthors });
    expect(s.incidents).toHaveLength(1);
    expect(s.points[0]!.stock.water).toBe(300);
    expect(s.snapshotGen).toBeUndefined();
  });

  it('migawka + zdarzenie z torby, którego migawka nie obejmuje → oba na mapie', () => {
    const atNode = hazard(A, 'collapse', 0, T0);
    const witness = hazard(B, 'fire', 3000, T0 + MIN); // świadek w pokoju bez węzła
    const s = merge([snap([atNode], T0 + 2 * MIN)], [...seed, witness], { trustedNodes, seedAuthors });
    expect(s.incidents.map((i) => i.category).sort()).toEqual(['collapse', 'fire']);
  });

  it('zgłoszenie już w migawce nie liczy się drugi raz (reportIds / acked)', () => {
    const h = hazard(A, 'collapse', 0, T0);
    const s = merge([snap([h], T0 + MIN, [h])], [...seed, h], { trustedNodes, seedAuthors });
    expect(s.incidents).toHaveLength(1);
    expect(s.incidents[0]!.reports).toBe(1);
    expect(s.covered.has(h.id.slice(0, 16))).toBe(true);
  });

  it('zgłoszenie w acked, ale bez incydentu w migawce (pusta treść, limit) zostaje na mapie z torby', () => {
    const h = hazard(A, 'collapse', 0, T0);
    const empty = decodeSnapshot(signSnapshot({ view: 'resident', points: [], incidents: [], acked: [fromHex(h.id.slice(0, 16))] }, NODE, T0 + MIN));
    const s = merge([empty], [...seed, h], { trustedNodes, seedAuthors });
    expect(s.incidents.map((i) => i.id)).toEqual([h.id]);
    expect(s.covered.has(h.id.slice(0, 16))).toBe(true); // dla „Moje”: dotarło do węzła
    expect(s.points).toHaveLength(1); // punkty z danych startowych, gdy migawka ich nie ma
  });

  it('nowe zgłoszenie z torby obok incydentu z migawki dołącza do niego i podnosi wiarygodność', () => {
    const h = hazard(A, 'accident', 0, T0);
    const h2 = hazard(B, 'accident', 80, T0 + 5 * MIN);
    const s = merge([snap([h], T0 + MIN)], [...seed, h2], { trustedNodes, seedAuthors });
    expect(s.incidents).toHaveLength(1);
    expect(s.incidents[0]!).toMatchObject({ id: h.id, reports: 2, authors: 2, score: 2, label: 'verified' });
    expect(s.incidents[0]!.reportIds).toContain(h2.id.slice(0, 16));
  });

  it('ASSIGN z torby i DENY z torby zmieniają incydent z migawki', () => {
    const h = hazard(A, 'flood', 0, T0);
    const asg = ev(NODE, 'ASSIGN', T0 + 2 * MIN, { ref: fromHex(h.id), team: fromHex(team.id.slice(0, 16)) });
    const deny = ev(C, 'DENY', T0 + 3 * MIN, { ref: fromHex(h.id) });
    const s = merge([snap([h], T0 + MIN)], [...seed, asg, deny], { trustedNodes, seedAuthors });
    expect(s.incidents[0]!.assigned).toMatchObject({ teamName: 'OSP Ekipa 1', at: T0 + 2 * MIN });
    expect(s.incidents[0]!).toMatchObject({ denies: 1, score: 0, label: 'false_alarm' });
  });

  it('CLOSE resolved od węzła z torby zdejmuje incydent z migawki; od obcego nie', () => {
    const h = hazard(A, 'gas', 0, T0);
    const fake = ev(C, 'CLOSE', T0 + 2 * MIN, { ref: fromHex(h.id), reason: 'resolved' });
    expect(merge([snap([h], T0 + MIN)], [...seed, fake], { trustedNodes, seedAuthors }).incidents).toHaveLength(1);
    const res = ev(NODE, 'CLOSE', T0 + 2 * MIN, { ref: fromHex(h.id), reason: 'resolved' });
    expect(merge([snap([h], T0 + MIN)], [...seed, res], { trustedNodes, seedAuthors }).incidents).toHaveLength(0);
  });

  it('zapasy: stan z migawki + STOCK_DELTA z torby; objęte przez migawkę nie liczą się drugi raz', () => {
    const d1 = ev(A, 'STOCK_DELTA', T0 + MIN, { ref: fromHex(point.id), resource: 'water', delta: -10 });
    const d2 = ev(B, 'STOCK_DELTA', T0 + 2 * MIN, { ref: fromHex(point.id), resource: 'water', delta: -5 });
    const sn = snap([d1], T0 + 90_000, [d1]); // węzeł zna −10
    const s = merge([sn], [...seed, d1, d2], { trustedNodes, seedAuthors });
    expect(s.points).toHaveLength(1);
    expect(s.points[0]!.stock.water).toBe(285);
    // prognoza przeliczona po zmianie: woda 285·24/(10·3) = 228 h < żywność 100·24/10 = 240 h
    expect(s.points[0]!.forecast).toEqual({ hours: 228, resource: 'water', color: 'green' });
  });

  it('z dwóch migawek tego samego węzła liczy się nowsza; migawka od obcego klucza jest pomijana', () => {
    const h1 = hazard(A, 'fire', 0, T0);
    const h2 = hazard(B, 'flood', 2000, T0 + MIN);
    const old = snap([h1], T0 + MIN);
    const fresh = snap([h1, h2], T0 + 2 * MIN);
    const s = merge([fresh, old], [...seed], { trustedNodes, seedAuthors });
    expect(s.incidents).toHaveLength(2);
    expect(s.snapshotGen).toBe(T0 + 2 * MIN);
    expect(merge([fresh], [...seed], { trustedNodes: new Set(), seedAuthors }).incidents).toHaveLength(0);
  });
});
