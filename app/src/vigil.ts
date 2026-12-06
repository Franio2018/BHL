// Czuwanie po własnym SOS (N-24, UC-13): telefon co jakiś czas pyta, czy poszkodowany jest
// przytomny; bez odpowiedzi sam włącza dźwięk, latarkę i jasny ekran. Funkcja wyłącznie lokalna:
// nic tu nie tworzy zdarzeń i nic nie wychodzi z telefonu. Czyste funkcje, testy w vigil.test.ts.
import type { MyReport } from './situation.ts';

/** Prośba „Czy jesteś przytomny?” po tylu ms od ostatniej reakcji. */
export const ASK_AFTER = 3 * 60_000;
/** Alarm po tylu ms prośby bez reakcji. */
export const ALARM_AFTER = 60_000;
/** Poniżej tego poziomu baterii (%) latarka miga rzadziej. */
export const LOW_BATTERY = 15;

export type VigilPhase = 'off' | 'watching' | 'asking' | 'alarm';

/**
 * Faza czuwania. `active`: jest moje SOS, które już wyszło (po „Cofnij”) i nie jest zamknięte.
 * `lastAck`: ostatnia reakcja użytkownika (dotknięcie, przycisk głośności) albo start czuwania.
 */
export function vigilPhase(active: boolean, lastAck: number, now: number): VigilPhase {
  if (!active) return 'off';
  const idle = now - lastAck;
  if (idle < ASK_AFTER) return 'watching';
  if (idle < ASK_AFTER + ALARM_AFTER) return 'asking';
  return 'alarm';
}

/** Ile ms zostało do następnej fazy (do licznika na ekranie); 0 w alarmie i poza czuwaniem. */
export function vigilRemaining(phase: VigilPhase, lastAck: number, now: number): number {
  if (phase === 'watching') return Math.max(0, lastAck + ASK_AFTER - now);
  if (phase === 'asking') return Math.max(0, lastAck + ASK_AFTER + ALARM_AFTER - now);
  return 0;
}

/** Odpowiedź na „Dla kogo?” w ankiecie SOS. Zostaje na telefonie (nie idzie w `SURVEY`). */
export type SosFor = 'self' | 'other';

/**
 * Moje SOS, które uruchamia czuwanie: najnowsze własne SOS po oknie „Cofnij” (nie `held`),
 * nie zamknięte (`CLOSE` od autora albo węzła kończy czuwanie) i nie wysłane „dla kogoś obok”.
 * Bez odpowiedzi na „Dla kogo?” czuwamy: nieprzytomny nie odpowie na ankietę.
 */
export function vigilSos(mine: readonly MyReport[], sosFor: (id: string) => SosFor | undefined = () => undefined): MyReport | undefined {
  return mine
    .filter((r) => r.kind === 'SOS' && r.status !== 'held' && r.status !== 'closed')
    .filter((r) => sosFor(r.item.event.id) !== 'other')
    .sort((a, b) => b.item.event.ts - a.item.event.ts)[0];
}

/**
 * Ekran SOS przy starcie aplikacji (audyt UI, W1): moje otwarte SOS jak w `vigilSos`,
 * ale bez względu na „Dla kogo?” (SOS dla kogoś obok też ma wrócić na ekran po restarcie).
 */
export function resumeSos(mine: readonly MyReport[]): string | undefined {
  return vigilSos(mine)?.item.event.id;
}

/**
 * Wzór latarki: SOS alfabetem Morse'a (··· – – – ···) jako naprzemienne [świeci, ciemno] w ms,
 * potem przerwa. Przy słabej baterii jeden błysk co 10 s.
 */
export function torchPattern(battery: number | undefined): number[] {
  if (battery !== undefined && battery < LOW_BATTERY) return [300, 9_700];
  const dot = 250;
  const dash = 750;
  const out: number[] = [];
  for (const on of [dot, dot, dot, dash, dash, dash, dot, dot, dot]) out.push(on, dot);
  out[out.length - 1] = 2_000; // przerwa po całym SOS
  return out;
}

/** Wzór dźwięku: [dźwięk, cisza] w ms, w pętli. */
export const BEEP_PATTERN = [600, 400];
