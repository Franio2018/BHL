import { describe, expect, it } from 'vitest';
import { createEvent, fromHex, generateKeyPair, isPointStale, points, toHex, type Event, type KeyPair } from '../src/index.ts';

const T0 = 1_800_000_000_000;
const SEED = generateKeyPair();
const [A, B] = [generateKeyPair(), generateKeyPair()];
const ev = (k: KeyPair, type: Parameters<typeof createEvent>[0]['type'], ts: number, data: Record<string, unknown>): Event =>
  createEvent({ secretKey: k.secretKey, publicKey: k.publicKey, type, ts, data });

const point = ev(SEED, 'POINT', T0, {
  name: 'Punkt wody', kind: 'water', pos: { lat: 52_212_900, lon: 21_001_100, acc: 10, fixTs: T0 },
  capacity: 0, generator: false, stock: { water: 100, food: 0, fuel: 0, meds: 0 }, people: 0,
});
const delta = (k: KeyPair, ts: number, resource: string, d: number) => ev(k, 'STOCK_DELTA', ts, { ref: fromHex(point.id), resource, delta: d });
const status = (k: KeyPair, ts: number, s: string) => ev(k, 'POINT_STATUS', ts, { ref: fromHex(point.id), status: s });

describe('points(): zapasy jako PN-Counter (W-22.3)', () => {
  it('100 l wody, −10 i −5 z dwóch telefonów offline → 85 l, w każdej kolejności', () => {
    const d1 = delta(A, T0 + 1000, 'water', -10);
    const d2 = delta(B, T0 + 1000, 'water', -5);
    for (const order of [[point, d1, d2], [d2, point, d1], [d1, d2, point]]) expect(points(order)[0]!.stock.water).toBe(85);
  });

  it('liczba osób przez STOCK_DELTA people; updatedAt = najnowsza zmiana', () => {
    const [p] = points([point, delta(A, T0 + 5000, 'people', 12), delta(B, T0 + 9000, 'people', -2)]);
    expect(p!.people).toBe(10);
    expect(p!.updatedAt).toBe(T0 + 9000);
  });

  it('POINT tylko od klucza seed, jeśli podany', () => {
    const fake = ev(A, 'POINT', T0, { ...point.data });
    expect(points([point, fake], { seedAuthors: new Set([toHex(SEED.publicKey)]) })).toHaveLength(1);
  });
});

describe('points(): status jako LWW (W-32.2)', () => {
  it('wygrywa nowszy ts; remis rozstrzyga większy author', () => {
    expect(points([point, status(A, T0 + 2000, 'full'), status(B, T0 + 1000, 'closed')])[0]!.status).toBe('full');
    const sa = status(A, T0 + 3000, 'full');
    const sb = status(B, T0 + 3000, 'closed');
    const winner = sa.author > sb.author ? 'full' : 'closed';
    expect(points([point, sa, sb])[0]!.status).toBe(winner);
    expect(points([sb, point, sa])[0]!.status).toBe(winner);
  });
});

describe('świeżość punktu (W-51.1)', () => {
  it('starsze niż 6 h → nieaktualne; nowy STOCK_DELTA usuwa ostrzeżenie', () => {
    const now = T0 + 7 * 3_600_000;
    expect(isPointStale(points([point])[0]!, now)).toBe(true);
    expect(isPointStale(points([point, delta(A, now - 60_000, 'water', -1)])[0]!, now)).toBe(false);
  });
});
