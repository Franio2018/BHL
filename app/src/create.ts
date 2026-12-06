// Tworzenie własnych zgłoszeń. SOS i HAZARD nie czekają na GPS: bez fixu wychodzą z `noLocation` (W-05.4).
import { fromHex, hazardData, sosData, toPos, type HazardCategory } from '@iskra/core';
import { mesh } from './api/index.ts';
import { alarm } from './alarm.ts';

async function currentPos() {
  const fix = await mesh.lastFix();
  return fix ? toPos(fix.lat, fix.lon, fix.accuracy, fix.ts) : undefined;
}

export async function publishSos(): Promise<string> {
  const [pos, battery] = await Promise.all([currentPos(), mesh.battery()]);
  const { id } = await mesh.publish({ type: 'SOS', data: sosData({ pos, battery }) });
  return id;
}

export async function publishHazard(category: HazardCategory): Promise<string> {
  const [pos, battery] = await Promise.all([currentPos(), mesh.battery()]);
  const { id } = await mesh.publish({ type: 'HAZARD', data: hazardData({ category, pos, battery }) });
  return id;
}

/** „🩹 Są ranni” (W-06.2): osobne `SURVEY`, podnosi priorytet zgłoszenia. */
export async function publishInjured(ref: string): Promise<string> {
  const { id } = await mesh.publish({ type: 'SURVEY', data: { ref: fromHex(ref), injured: true } });
  return id;
}

/** Jedna odpowiedź z ankiety po SOS = jedno `SURVEY` z `ref` = id SOS (W-49.1). */
export async function publishSurvey(ref: string, answer: { what: string } | { people: number } | { injured: boolean }): Promise<string> {
  const { id } = await mesh.publish({ type: 'SURVEY', data: { ref: fromHex(ref), ...answer } });
  return id;
}

/** „Już nieaktualne” (W-07.2): `DENY {ref}` do cudzego zgłoszenia, −1 do wiarygodności incydentu. */
export async function publishDeny(ref: string): Promise<string> {
  const { id } = await mesh.publish({ type: 'DENY', data: { ref: fromHex(ref) } });
  return id;
}

/** „Jestem bezpieczny” (`safe`) albo „To była pomyłka” (`mistake`) do własnego zgłoszenia (W-10.1). */
export async function publishClose(ref: string, reason: 'safe' | 'mistake'): Promise<string> {
  const { id } = await mesh.publish({ type: 'CLOSE', data: { ref: fromHex(ref), reason } });
  return id;
}

/**
 * Wibracja z pełną siłą przez wtyczkę `Alarm` (natywnie: amplituda 255, kategoria alarmu).
 * Starsze APK bez tej metody i przeglądarka: zwykłe `navigator.vibrate`.
 */
export function vibrate(pattern: number | number[]): void {
  const list = Array.isArray(pattern) ? pattern : [pattern];
  alarm.vibrate({ pattern: list }).catch(() => {
    try {
      navigator.vibrate?.(list);
    } catch {
      /* brak wibracji w przeglądarce: bez znaczenia */
    }
  });
}
