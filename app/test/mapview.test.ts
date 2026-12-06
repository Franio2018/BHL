// Mapa i punkty na telefonie: W-12.4, W-12.5, W-51.1, W-32.2.
import { describe, expect, it } from 'vitest';
import { createEvent, fromHex, generateKeyPair, toHex, toPos, type PointState } from '@iskra/core';
import { FakeMesh, memoryKV } from '../src/api/fake-mesh.ts';
import { distanceText, forecastText, parseHidden, pointAge, uncertainty, visiblePoints } from '../src/mapview.ts';
import { phonePoints } from '../src/situation.ts';

const T0 = 1_800_000_000_000;
const H = 3_600_000;
const seedKey = generateKeyPair();
const seedAuthors = new Set([toHex(seedKey.publicKey)]);
const point = (kind: string, ts = T0 - 7 * H) =>
  createEvent({
    secretKey: seedKey.secretKey, publicKey: seedKey.publicKey, type: 'POINT', ts,
    data: { name: `Punkt ${kind}`, kind, pos: toPos(52.2185, 20.99, 10, ts), people: 40, generator: kind === 'power', stock: { water: 120, food: 40, fuel: 20 } },
  });

describe('filtry typów punktów (W-12.4)', () => {
  it('ukryte typy z preferencji; śmieci i nieznane typy pomijane', () => {
    expect([...parseHidden('["water","nope",3]')]).toEqual(['water']);
    expect(parseHidden('{zepsute').size).toBe(0);
    expect(parseHidden(null).size).toBe(0);
    const pts = phonePoints([], [point('water'), point('power'), point('shelter')], seedAuthors);
    expect(visiblePoints(pts, parseHidden('["water","shelter"]')).map((p) => p.kind)).toEqual(['power']);
  });

  it('prognoza z forecast(): tekst i kolor', () => {
    const pts = phonePoints([], [point('water'), point('power')], seedAuthors);
    const [w, p] = ['water', 'power'].map((k) => pts.find((x) => x.kind === k));
    // 40 osób: woda 120 l / (40 × 3 l/dobę) = 24 h; żywność 40 racji / 40 = 24 h; agregat: 20 l / 2 l/h = 10 h
    expect(forecastText(w!)).toBe('⏳ 24 h · kończy się woda');
    expect(w!.forecast!.color).toBe('green');
    expect(forecastText(p!)).toBe('⏳ 10 h · kończy się paliwo');
    expect(p!.forecast!.color).toBe('red');
    expect(forecastText({} as PointState)).toBeUndefined();
  });
});

describe('wiek danych punktu (W-51.1)', () => {
  it('starsze niż 6 h → ostrzeżenie; nowy STOCK_DELTA je usuwa', async () => {
    const pt = point('water');
    const [p] = phonePoints([], [pt], seedAuthors);
    expect(pointAge(p!, T0)).toEqual({ text: 'dane sprzed 7 h, mogą być nieaktualne', stale: true });
    expect(pointAge(p!, T0 - 2 * H)).toEqual({ text: 'dane sprzed 5 h', stale: false });

    const phone = new FakeMesh({ kv: memoryKV(), trustedNodes: new Set(), clock: () => T0 });
    await phone.publish({ type: 'STOCK_DELTA', data: { ref: fromHex(pt.id), resource: 'water', delta: -10 } });
    const [q] = phonePoints(await phone.bag(), [pt], seedAuthors);
    expect(pointAge(q!, T0 + 60_000)).toEqual({ text: 'dane sprzed 1 min', stale: false });
    expect(pointAge(q!, T0).text).toBe('dane sprzed chwili');
  });
});

describe('niepewna pozycja (W-12.5)', () => {
  it('promień rośnie 1,4 m/s od fixu; po 15 min „ostatnio widziany”', () => {
    const pos = toPos(52.2185, 20.99, 10, T0);
    expect(uncertainty(pos, T0)).toEqual({ meters: 10 });
    expect(uncertainty(pos, T0 + 60_000)).toEqual({ meters: 10 + 84 });
    const old = uncertainty(pos, T0 + 20 * 60_000);
    expect(old.meters).toBe(10 + 1680);
    expect(old.lastSeen).toBe('ostatnio widziany 20 min temu');
  });
});

describe('status punktu od operatorów (W-32.2)', () => {
  it('dwa POINT_STATUS z różnych telefonów: wygrywa nowszy ts, remis rozstrzyga większy author', async () => {
    const pt = point('shelter');
    let now = T0;
    const [a, b] = [0, 1].map(() => new FakeMesh({ kv: memoryKV(), trustedNodes: new Set(), clock: () => now }));
    await a!.publish({ type: 'POINT_STATUS', data: { ref: fromHex(pt.id), status: 'full' } });
    now += 1000;
    await b!.publish({ type: 'POINT_STATUS', data: { ref: fromHex(pt.id), status: 'closed' } });
    const both = [...(await a!.bag()), ...(await b!.bag())];
    expect(phonePoints(both, [pt], seedAuthors)[0]!.status).toBe('closed');
    expect(phonePoints([...both].reverse(), [pt], seedAuthors)[0]!.status).toBe('closed');

    // remis ts: dwa nowe telefony w tej samej ms
    now += 1000;
    const [c, d] = [0, 1].map(() => new FakeMesh({ kv: memoryKV(), trustedNodes: new Set(), clock: () => now }));
    await c!.publish({ type: 'POINT_STATUS', data: { ref: fromHex(pt.id), status: 'open' } });
    await d!.publish({ type: 'POINT_STATUS', data: { ref: fromHex(pt.id), status: 'full' } });
    const tie = [...(await c!.bag()), ...(await d!.bag())];
    const winner = tie.reduce((x, y) => (x.event.author > y.event.author ? x : y)).event.data.status;
    expect(phonePoints(tie, [pt], seedAuthors)[0]!.status).toBe(winner);
    expect(phonePoints([...tie].reverse(), [pt], seedAuthors)[0]!.status).toBe(winner);
  });
});

describe('odległość na liście „W pobliżu” (makieta 08)', () => {
  const me = { lat: 52.2185, lon: 20.99 };
  it('do 1 km co 10 m, dalej km z przecinkiem; bez pozycji nic', () => {
    expect(distanceText(me, toPos(52.2185 + 350 / 111_320, 20.99, 10, T0))).toBe('350 m');
    expect(distanceText(me, toPos(52.2185, 20.99, 10, T0))).toBe('10 m');
    expect(distanceText(me, toPos(52.2185 + 1_234 / 111_320, 20.99, 10, T0))).toBe('1,2 km');
    expect(distanceText(undefined, toPos(52.2185, 20.99, 10, T0))).toBeUndefined();
  });
});
