import { describe, expect, it } from 'vitest';
import type { MyReport } from '../src/situation.ts';
import { ALARM_AFTER, ASK_AFTER, resumeSos, torchPattern, vigilPhase, vigilRemaining, vigilSos } from '../src/vigil.ts';

const T = 1_800_000_000_000;
const rep = (id: string, kind: 'SOS' | 'HAZARD', status: MyReport['status'], ts: number) =>
  ({ kind, status, item: { event: { id, ts } } }) as unknown as MyReport;

describe('czuwanie po własnym SOS (N-24)', () => {
  it('bez aktywnego SOS czuwanie jest wyłączone', () => {
    expect(vigilPhase(false, T, T + 10 * ASK_AFTER)).toBe('off');
  });

  it('prośba po 3 min bez reakcji, alarm po kolejnych 60 s', () => {
    expect(vigilPhase(true, T, T)).toBe('watching');
    expect(vigilPhase(true, T, T + ASK_AFTER - 1)).toBe('watching');
    expect(vigilPhase(true, T, T + ASK_AFTER)).toBe('asking');
    expect(vigilPhase(true, T, T + ASK_AFTER + ALARM_AFTER - 1)).toBe('asking');
    expect(vigilPhase(true, T, T + ASK_AFTER + ALARM_AFTER)).toBe('alarm');
  });

  it('reakcja zeruje licznik, także w alarmie', () => {
    const ack = T + ASK_AFTER + ALARM_AFTER + 5_000;
    expect(vigilPhase(true, T, ack)).toBe('alarm');
    expect(vigilPhase(true, ack, ack)).toBe('watching');
    expect(vigilPhase(true, ack, ack + ASK_AFTER - 1)).toBe('watching');
  });

  it('licznik do następnej fazy', () => {
    expect(vigilRemaining('watching', T, T + 1_000)).toBe(ASK_AFTER - 1_000);
    expect(vigilRemaining('asking', T, T + ASK_AFTER + 10_000)).toBe(ALARM_AFTER - 10_000);
    expect(vigilRemaining('alarm', T, T + 10 * ASK_AFTER)).toBe(0);
  });

  it('czuwa tylko nad własnym SOS po „Cofnij”, nie zamkniętym; najnowsze wygrywa', () => {
    expect(vigilSos([rep('h', 'HAZARD', 'waiting', T)])).toBeUndefined();
    expect(vigilSos([rep('s', 'SOS', 'held', T)])).toBeUndefined();
    expect(vigilSos([rep('s', 'SOS', 'closed', T)])).toBeUndefined();
    for (const st of ['waiting', 'delivered', 'assigned'] as const) {
      expect(vigilSos([rep('s', 'SOS', st, T)])?.item.event.id).toBe('s');
    }
    const got = vigilSos([rep('old', 'SOS', 'waiting', T), rep('new', 'SOS', 'delivered', T + 1), rep('x', 'SOS', 'closed', T + 2)]);
    expect(got?.item.event.id).toBe('new');
  });

  it('latarka: SOS Morse’em, przy słabej baterii jeden błysk co 10 s', () => {
    const p = torchPattern(80);
    expect(p).toHaveLength(18);
    expect(p.filter((_, i) => i % 2 === 0)).toEqual([250, 250, 250, 750, 750, 750, 250, 250, 250]);
    expect(torchPattern(undefined)).toEqual(p);
    expect(torchPattern(10)).toEqual([300, 9_700]);
    expect(torchPattern(10).reduce((a, b) => a + b)).toBe(10_000);
  });
});

describe('„Dla kogo?” w ankiecie SOS (N-24)', () => {
  it('SOS „dla kogoś obok” nie uruchamia czuwania; „dla mnie” i brak odpowiedzi tak', () => {
    const s = [rep('s', 'SOS', 'waiting', T)];
    expect(vigilSos(s, () => 'other')).toBeUndefined();
    expect(vigilSos(s, () => 'self')?.item.event.id).toBe('s');
    expect(vigilSos(s, () => undefined)?.item.event.id).toBe('s');
    expect(vigilSos(s)?.item.event.id).toBe('s');
  });

  it('starsze SOS „dla mnie” zostaje pod czuwaniem, gdy nowsze jest „dla kogoś obok”', () => {
    const s = [rep('mine', 'SOS', 'waiting', T), rep('neighbour', 'SOS', 'waiting', T + 1)];
    expect(vigilSos(s, (id) => (id === 'neighbour' ? 'other' : 'self'))?.item.event.id).toBe('mine');
  });
});

describe('restart w trakcie SOS (audyt UI, W1)', () => {
  it('start otwiera najnowsze moje otwarte SOS; bez niego zostaje Główna', () => {
    expect(resumeSos([])).toBeUndefined();
    expect(resumeSos([rep('h', 'HAZARD', 'waiting', T)])).toBeUndefined();
    expect(resumeSos([rep('s', 'SOS', 'closed', T)])).toBeUndefined();
    expect(resumeSos([rep('s', 'SOS', 'held', T)])).toBeUndefined();
    expect(resumeSos([rep('old', 'SOS', 'assigned', T), rep('new', 'SOS', 'delivered', T + 1), rep('c', 'SOS', 'closed', T + 2)])).toBe('new');
  });
});
