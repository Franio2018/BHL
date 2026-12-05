// Prognoza przetrwania (W-33.1, LOGIKA.md, pkt 6).
import { describe, expect, it } from 'vitest';
import { createEvent, fromHex, generateKeyPair, toHex, type Event, type KeyPair } from '../src/index.ts';
import { forecast, forecastColor, hoursByResource, points } from '../src/index.ts';

const stock = (water: number, food: number, fuel: number, meds = 0) => ({ water, food, fuel, meds });

describe('forecast()', () => {
  it('liczba osób zmienia prognozę wody i żywności, nie paliwa', () => {
    const a = hoursByResource({ people: 10, generator: true, stock: stock(300, 50, 40) });
    const b = hoursByResource({ people: 20, generator: true, stock: stock(300, 50, 40) });
    expect(a).toEqual({ water: 240, food: 120, fuel: 20 });
    expect(b).toEqual({ water: 120, food: 60, fuel: 20 });
  });

  it('punkt bez agregatu nie ma prognozy paliwa', () => {
    expect(hoursByResource({ people: 10, generator: false, stock: stock(300, 50, 40) }).fuel).toBeUndefined();
  });

  it('prognoza = minimum z nazwą zasobu; godziny w dół', () => {
    // szpital polowy z seed: 40 osób, woda 400 l (80 h), żywność 80 (48 h), paliwo 20 l (10 h)
    expect(forecast({ people: 40, generator: true, stock: stock(400, 80, 20, 300) })).toEqual({ hours: 10, resource: 'fuel', color: 'red' });
    expect(forecast({ people: 7, generator: false, stock: stock(10, 100, 0) })).toEqual({ hours: 11, resource: 'water', color: 'red' });
  });

  it('bez osób i bez agregatu nie ma czego odliczać', () => {
    expect(forecast({ people: 0, generator: false, stock: stock(100, 0, 0) })).toBeUndefined();
  });

  it('pusty magazyn przy ludziach = 0 h, czerwony', () => {
    expect(forecast({ people: 5, generator: false, stock: stock(0, 10, 0) })).toEqual({ hours: 0, resource: 'water', color: 'red' });
  });

  it('progi kolorów: < 12 h czerwony, < 24 h żółty', () => {
    expect([0, 11, 12, 23, 24, 500].map(forecastColor)).toEqual(['red', 'red', 'yellow', 'yellow', 'green', 'green']);
  });
});

describe('points() z prognozą', () => {
  const SEED: KeyPair = generateKeyPair();
  const OP: KeyPair = generateKeyPair();
  const T0 = 1_800_000_000_000;
  const ev = (k: KeyPair, type: Parameters<typeof createEvent>[0]['type'], ts: number, data: Record<string, unknown>): Event =>
    createEvent({ secretKey: k.secretKey, publicKey: k.publicKey, type, ts, data });
  const shelter = ev(SEED, 'POINT', T0, {
    name: 'Schronienie', kind: 'shelter', pos: { lat: 52_212_900, lon: 21_001_100, acc: 10, fixTs: T0 },
    capacity: 120, generator: false, stock: stock(60, 100, 0), people: 10,
  });
  const delta = (ts: number, resource: string, d: number) => ev(OP, 'STOCK_DELTA', ts, { ref: fromHex(shelter.id), resource, delta: d });
  const opts = { seedAuthors: new Set([toHex(SEED.publicKey)]) };

  it('prognoza przelicza się po zmianie zapasu i liczby osób', () => {
    expect(points([shelter], opts)[0]!.forecast).toEqual({ hours: 48, resource: 'water', color: 'green' });
    expect(points([shelter, delta(T0 + 1, 'water', -40)], opts)[0]!.forecast).toEqual({ hours: 16, resource: 'water', color: 'yellow' });
    expect(points([shelter, delta(T0 + 1, 'water', -40), delta(T0 + 2, 'people', 10)], opts)[0]!.forecast).toEqual({ hours: 8, resource: 'water', color: 'red' });
  });
});
