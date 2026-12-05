import { describe, expect, it } from 'vitest';
import vectors from '../../testvectors/prioritize.json' with { type: 'json' };
import { decodeWire, fromHex, narrowLinkOnly, prioClass, prioritize } from '../src/index.ts';

const events = vectors.events.map((e) => decodeWire(fromHex(e.wire)));

describe('prioritize.json (W-21.1)', () => {
  it('kolejność zgodna z wektorem', () => {
    expect(prioritize(events).map((e) => e.id)).toEqual(vectors.expected.map((e) => e.id));
  });

  it('wynik nie zależy od kolejności napływu', () => {
    for (let i = 0; i < 20; i++) {
      const shuffled = [...events].sort(() => Math.random() - 0.5);
      expect(prioritize(shuffled).map((e) => e.id)).toEqual(vectors.expected.map((e) => e.id));
    }
  });

  it('SOS w klasie 0, przed wszystkimi zdarzeniami klas 1–4', () => {
    const order = prioritize(events);
    const lastSos = order.map((e) => e.type).lastIndexOf('SOS');
    expect(order.slice(0, lastSos + 1).every((e) => prioClass(e, events) === 0)).toBe(true);
    const onlySosAndHazard = prioritize(events.filter((e) => e.type === 'SOS' || e.type === 'HAZARD'));
    expect(onlySosAndHazard[0]!.type).toBe('SOS');
    const classes = order.map((e) => prioClass(e, events));
    expect([...classes].sort()).toEqual(classes);
  });

  it('LOCATION_UPDATE dziedziczy klasę SOS; HAZARD z rannymi ma klasę 1', () => {
    const byType = (t: string) => events.filter((e) => e.type === t);
    const [locA, locB] = byType('LOCATION_UPDATE');
    expect([prioClass(locA!, events), prioClass(locB!, events)].sort()).toEqual([0, 3]);
    const classesHz = byType('HAZARD').map((e) => prioClass(e, events)).sort();
    expect(classesHz).toEqual([1, 3]);
  });

  it('wąskie łącza: tylko klasa 0–1', () => {
    const narrow = narrowLinkOnly(events);
    expect(narrow.every((e) => prioClass(e, events) <= 1)).toBe(true);
    expect(narrow.length).toBeGreaterThan(0);
  });
});
