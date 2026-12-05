import { describe, expect, it } from 'vitest';
import {
  assignments, createEvent, credibilityText, points, fromHex, generateKeyPair, incidents, prioClass, radius, reportRadius, shortId, sosList,
  toHex, type Event, type KeyPair, type Pos,
} from '../src/index.ts';

const T0 = 1_800_000_000_000;
const MIN = 60_000;
const [A, B, C] = [generateKeyPair(), generateKeyPair(), generateKeyPair()];
const NODE = generateKeyPair();
const SEED = generateKeyPair();
const trustedNodes = new Set([toHex(NODE.publicKey)]);

const ev = (k: KeyPair, type: Parameters<typeof createEvent>[0]['type'], ts: number, data: Record<string, unknown>): Event =>
  createEvent({ secretKey: k.secretKey, publicKey: k.publicKey, type, ts, data });

/** Pozycja `m` metrów na północ od punktu bazowego, fix w chwili `ts`. */
const at = (m: number, ts: number, acc = 10): Pos => ({ lat: 52_218_500 + Math.round(m / 0.11132), lon: 20_990_010, acc, fixTs: ts });
const hazard = (k: KeyPair, category: string, m: number, ts: number) => ev(k, 'HAZARD', ts, { category, pos: at(m, ts) });

describe('incidents(): deduplikacja (W-26.1)', () => {
  it('dwa „Wypadek” 50 m od siebie → 1 incydent', () => {
    const r = incidents([hazard(A, 'accident', 0, T0), hazard(B, 'accident', 50, T0 + MIN)], { trustedNodes });
    expect(r).toHaveLength(1);
    expect(r[0]!.reports).toBe(2);
  });

  it('„Pożar” w tym samym miejscu → osobny incydent', () => {
    expect(incidents([hazard(A, 'accident', 0, T0), hazard(B, 'fire', 0, T0 + MIN)], { trustedNodes })).toHaveLength(2);
  });

  it('„Wypadek” 31 min później → osobny', () => {
    expect(incidents([hazard(A, 'accident', 0, T0), hazard(B, 'accident', 0, T0 + 31 * MIN)], { trustedNodes })).toHaveLength(2);
  });

  it('„Zalanie” 5 h później → ten sam', () => {
    expect(incidents([hazard(A, 'flood', 0, T0), hazard(B, 'flood', 0, T0 + 300 * MIN)], { trustedNodes })).toHaveLength(1);
  });

  it('okno liczy się od ostatniego zgłoszenia w incydencie', () => {
    const r = incidents([hazard(A, 'fire', 0, T0), hazard(B, 'fire', 0, T0 + 25 * MIN), hazard(C, 'fire', 0, T0 + 50 * MIN)], { trustedNodes });
    expect(r).toHaveLength(1);
  });

  it('250 m od pierwszego zgłoszenia → osobny', () => {
    expect(incidents([hazard(A, 'accident', 0, T0), hazard(B, 'accident', 250, T0)], { trustedNodes })).toHaveLength(2);
  });

  it('dwa SOS obok siebie → 2 pozycje', () => {
    const r = sosList([ev(A, 'SOS', T0, { pos: at(0, T0) }), ev(B, 'SOS', T0, { pos: at(5, T0) })], { trustedNodes });
    expect(r).toHaveLength(2);
  });
});

describe('promień zgłoszenia i na mapie (W-26.2)', () => {
  it('bez pozycji albo z rZ > 200 m: nie łączymy', () => {
    const noLoc = ev(B, 'HAZARD', T0 + MIN, { category: 'accident', noLocation: true });
    const vague = ev(C, 'HAZARD', T0 + MIN, { category: 'accident', pos: at(0, T0 + MIN, 250) });
    const r = incidents([hazard(A, 'accident', 0, T0), noLoc, vague], { trustedNodes });
    expect(r).toHaveLength(3);
    expect(r.filter((i) => i.uncertain)).toHaveLength(2);
  });

  it('stary fix w chwili zgłoszenia zwiększa rZ (1,4 m/s)', () => {
    const p = at(0, T0 - 10 * MIN);
    expect(reportRadius(p, T0)).toBeCloseTo(10 + 600 * 1.4);
    const late = ev(B, 'HAZARD', T0, { category: 'accident', pos: p });
    expect(incidents([hazard(A, 'accident', 0, T0), late], { trustedNodes })).toHaveLength(2);
  });

  it('wynik incidents() nie zależy od chwili liczenia; promień na mapie rośnie z czasem', () => {
    const evs = [hazard(A, 'accident', 0, T0), hazard(B, 'accident', 50, T0 + MIN)];
    expect(incidents(evs, { trustedNodes })).toEqual(incidents(evs, { trustedNodes }));
    const p = at(0, T0);
    expect(radius(p, T0)).toBe(10);
    expect(radius(p, T0 + 2 * 3_600_000)).toBeCloseTo(10 + 7200 * 1.4);
  });

  it('LOCATION_UPDATE od autora poprawia pozycję; od obcego nie', () => {
    const h = ev(A, 'HAZARD', T0, { category: 'flood', noLocation: true });
    const fromOther = ev(B, 'LOCATION_UPDATE', T0 + MIN, { ref: fromHex(h.id), pos: at(0, T0 + MIN) });
    expect(incidents([h, fromOther], { trustedNodes })[0]!.pos).toBeUndefined();
    const fromAuthor = ev(A, 'LOCATION_UPDATE', T0 + MIN, { ref: fromHex(h.id), pos: at(0, T0 + MIN) });
    expect(incidents([h, fromAuthor], { trustedNodes })[0]!.pos).toEqual(at(0, T0 + MIN));
  });
});

describe('wiarygodność (W-27.1)', () => {
  it('1 zgłoszenie → niepewne', () => {
    const [i] = incidents([hazard(A, 'accident', 0, T0)], { trustedNodes });
    expect(i!.label).toBe('uncertain');
    expect(credibilityText(i!)).toBe('niepewne (1 zgłoszenie)');
  });

  it('2 autorów → zweryfikowany (2 niezależne zgłoszenia)', () => {
    const [i] = incidents([hazard(A, 'accident', 0, T0), hazard(B, 'accident', 50, T0 + MIN)], { trustedNodes });
    expect(i!.label).toBe('verified');
    expect(credibilityText(i!)).toBe('zweryfikowany (2 niezależne zgłoszenia)');
  });

  it('ten sam autor 2 razy → niepewne', () => {
    const [i] = incidents([hazard(A, 'accident', 0, T0), hazard(A, 'accident', 30, T0 + MIN)], { trustedNodes });
    expect(i!.reports).toBe(2);
    expect(i!.label).toBe('uncertain');
  });

  it('zgłoszenie po 10 przeskokach → wynik bez zmian, przeskoki i kanał tylko informacyjnie', () => {
    const h = hazard(A, 'accident', 0, T0);
    const [i] = incidents([h], { trustedNodes, meta: new Map([[h.id, { hops: 10, via: 'mesh' }]]) });
    expect(i!.score).toBe(1);
    expect(i!.hopsMin).toBe(10);
    expect(i!.via).toEqual(['mesh']);
  });
});

describe('„Już nieaktualne” (DENY, W-07.2, W-27.2)', () => {
  const deny = (k: KeyPair, ref: string, ts: number) => ev(k, 'DENY', ts, { ref: fromHex(ref) });

  it('1 zgłoszenie + 1 DENY od innego autora → wynik 0, fałszywy alarm', () => {
    const h = hazard(A, 'flood', 0, T0);
    const [i] = incidents([h, deny(B, h.id, T0 + MIN)], { trustedNodes });
    expect(i!.score).toBe(0);
    expect(i!.denies).toBe(1);
    expect(i!.label).toBe('false_alarm');
    expect(credibilityText(i!)).toBe('fałszywy alarm (1 × „już nieaktualne”)');
  });

  it('ten sam autor DENY dwa razy liczy się raz; DENY do drugiego zgłoszenia incydentu też', () => {
    const h1 = hazard(A, 'accident', 0, T0);
    const h2 = hazard(B, 'accident', 40, T0 + MIN);
    const h3 = hazard(C, 'accident', 20, T0 + 2 * MIN);
    const [i] = incidents([h1, h2, h3, deny(B, h1.id, T0 + 3 * MIN), deny(B, h3.id, T0 + 4 * MIN)], { trustedNodes });
    expect(i!.score).toBe(2); // 3 autorów − 1 unikalny DENY
    expect(i!.label).toBe('verified');
    const [j] = incidents([h1, h2, deny(C, h2.id, T0 + 3 * MIN)], { trustedNodes });
    expect(j!.score).toBe(1);
    expect(credibilityText(j!)).toBe('niepewne (2 zgłoszenia, 1 × „już nieaktualne”)');
  });

  it('DENY do nieznanego zgłoszenia niczego nie zmienia', () => {
    const h = hazard(A, 'fire', 0, T0);
    const other = hazard(B, 'gas', 5000, T0);
    expect(incidents([h, deny(C, other.id, T0 + MIN)], { trustedNodes }).find((x) => x.id === h.id)!.score).toBe(1);
  });
});

describe('„Są ranni” (W-06.2)', () => {
  it('SURVEY.injured: incydent medyczny, HAZARD w klasie 1; bez niego klasa 3', () => {
    const h = hazard(A, 'collapse', 0, T0);
    const s = ev(A, 'SURVEY', T0 + 1000, { ref: fromHex(h.id), injured: true });
    expect(incidents([h, s], { trustedNodes })[0]!.injured).toBe(true);
    expect(prioClass(h, [s])).toBe(1);
    expect(prioClass(h)).toBe(3);
    expect(incidents([h], { trustedNodes })[0]!.injured).toBe(false);
  });
});

describe('przydziały i zamknięcia (LOGIKA.md, pkt 3, 3a)', () => {
  const team = ev(SEED, 'TEAM', T0 - 3_600_000, { name: 'OSP Ekipa 1' });

  it('ASSIGN od zaufanego węzła daje ekipę incydentowi (także przez also); od obcego klucza nie', () => {
    const h1 = hazard(A, 'accident', 0, T0);
    const h2 = hazard(B, 'accident', 40, T0 + MIN);
    const asg = ev(NODE, 'ASSIGN', T0 + 2 * MIN, { ref: fromHex(h2.id), team: shortId(team.id) });
    const fake = ev(C, 'ASSIGN', T0 + 3 * MIN, { ref: fromHex(h1.id), team: shortId(team.id) });
    expect(incidents([team, h1, h2, fake], { trustedNodes })[0]!.assigned).toBeUndefined();
    const [i] = incidents([team, h1, h2, asg, fake], { trustedNodes });
    expect(i!.assigned).toMatchObject({ teamName: 'OSP Ekipa 1', at: T0 + 2 * MIN });
    expect(assignments([asg, team], trustedNodes).get(h2.id)!.teamName).toBe('OSP Ekipa 1');
  });

  it('nowszy ASSIGN do tego samego ref wygrywa', () => {
    const team2 = ev(SEED, 'TEAM', T0 - 3_600_000, { name: 'PSP JRG 2' });
    const s = ev(A, 'SOS', T0, { noLocation: true });
    const a1 = ev(NODE, 'ASSIGN', T0 + MIN, { ref: fromHex(s.id), team: shortId(team.id) });
    const a2 = ev(NODE, 'ASSIGN', T0 + 2 * MIN, { ref: fromHex(s.id), team: shortId(team2.id) });
    const [x] = sosList([a2, team2, s, a1, team], { trustedNodes });
    expect(x!.status).toBe('assigned');
    expect(x!.assigned!.teamName).toBe('PSP JRG 2');
  });

  it('CLOSE od innego autora niż autor ref (i nie od węzła) niczego nie zamyka', () => {
    const s = ev(A, 'SOS', T0, { noLocation: true });
    const foreign = ev(B, 'CLOSE', T0 + MIN, { ref: fromHex(s.id), reason: 'mistake' });
    expect(sosList([s, foreign], { trustedNodes })).toHaveLength(1);
    const mine = ev(A, 'CLOSE', T0 + MIN, { ref: fromHex(s.id), reason: 'safe' });
    expect(sosList([s, mine], { trustedNodes })).toHaveLength(0);
    expect(sosList([s, mine], { trustedNodes, includeClosed: true })[0]!.status).toBe('closed');
  });

  it('CLOSE resolved od węzła zamyka incydent; od zwykłego autora resolved nie', () => {
    const h = hazard(A, 'fire', 0, T0);
    const fake = ev(A, 'CLOSE', T0 + MIN, { ref: fromHex(h.id), reason: 'resolved' });
    expect(incidents([h, fake], { trustedNodes })).toHaveLength(1);
    const res = ev(NODE, 'CLOSE', T0 + MIN, { ref: fromHex(h.id), reason: 'resolved' });
    expect(incidents([h, res], { trustedNodes })).toHaveLength(0);
  });
});

describe('niezależność od kolejności (W-22.2)', () => {
  it('100 permutacji daje identyczny wynik incidents(), sosList(), assignments(), points()', () => {
    const team = ev(SEED, 'TEAM', T0 - 3_600_000, { name: 'OSP Ekipa 1' });
    const evs: Event[] = [team];
    const keys = [A, B, C];
    for (let i = 0; i < 24; i++) {
      const cat = ['accident', 'fire', 'flood'][i % 3]!;
      evs.push(hazard(keys[i % 3]!, cat, (i * 37) % 400, T0 + i * 4 * MIN));
    }
    const s = ev(B, 'SOS', T0 + 5 * MIN, { pos: at(10, T0) });
    evs.push(s, ev(B, 'SURVEY', T0 + 6 * MIN, { ref: fromHex(s.id), injured: true }));
    evs.push(ev(A, 'SURVEY', T0 + 7 * MIN, { ref: fromHex(evs[3]!.id), injured: true }));
    evs.push(ev(NODE, 'ASSIGN', T0 + 8 * MIN, { ref: fromHex(evs[2]!.id), team: shortId(team.id) }));
    evs.push(ev(NODE, 'CLOSE', T0 + 9 * MIN, { ref: fromHex(evs[5]!.id), reason: 'resolved' }));
    evs.push(ev(C, 'DENY', T0 + 10 * MIN, { ref: fromHex(evs[1]!.id) }), ev(B, 'DENY', T0 + 10 * MIN, { ref: fromHex(evs[4]!.id) }));
    const pt = ev(SEED, 'POINT', T0, { name: 'Woda', kind: 'water', pos: at(0, T0), capacity: 0, generator: false, stock: { water: 100, food: 0, fuel: 0, meds: 0 }, people: 0 });
    evs.push(pt, ev(A, 'STOCK_DELTA', T0 + MIN, { ref: fromHex(pt.id), resource: 'water', delta: -10 }), ev(B, 'STOCK_DELTA', T0 + MIN, { ref: fromHex(pt.id), resource: 'water', delta: -5 }));
    evs.push(ev(A, 'POINT_STATUS', T0 + 2 * MIN, { ref: fromHex(pt.id), status: 'full' }), ev(B, 'POINT_STATUS', T0 + 2 * MIN, { ref: fromHex(pt.id), status: 'closed' }));

    const calc = (list: Event[]) =>
      JSON.stringify({
        i: incidents(list, { trustedNodes, includeClosed: true }),
        s: sosList(list, { trustedNodes, includeClosed: true }),
        a: [...assignments(list, trustedNodes)].sort(),
        p: points(list),
      });
    const expected = calc(evs);
    let seed = 42;
    const rnd = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31);
    for (let n = 0; n < 100; n++) {
      const p = [...evs];
      for (let i = p.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [p[i], p[j]] = [p[j]!, p[i]!];
      }
      expect(calc(p)).toBe(expected);
    }
  });
});
