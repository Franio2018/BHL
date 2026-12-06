// Pozycja dosłana po fakcie (W-05.4, FUNKCJE.md, PLAN.md N-04): SOS i zgłoszenie nie czekają na GPS
// i wychodzą z `noLocation`. Gdy telefon złapie fix, dosyłamy `LOCATION_UPDATE {ref, pos}` do własnych
// zgłoszeń bez pozycji. Stan (`sosList`, `incidents`) już bierze najlepszą pozycję autora z tych zdarzeń.
// Czysta logika bez API przeglądarki; strażnik w components/LocationFollowUp.tsx.
import { toHex } from '@iskra/core';
import type { BagItem, Fix } from './api/mesh.ts';

/** Starszy fix nie mówi, gdzie telefon jest teraz. */
export const MAX_FIX_AGE = 2 * 60_000;
/**
 * Zagrożenie jest tam, gdzie było zgłoszenie, a człowiek mógł już odejść: fix dosyłamy tylko, gdy przyszedł
 * niedługo po zgłoszeniu. SOS dotyczy osoby, więc jego pozycja przydaje się zawsze, póki SOS jest otwarte.
 */
export const HAZARD_FIX_WINDOW = 2 * 60_000;

const refOf = (b: BagItem): string | undefined => {
  const r = b.event.data.ref;
  return r instanceof Uint8Array ? toHex(r) : undefined;
};

/** Id własnych SOS / HAZARD, którym należy się `LOCATION_UPDATE` z tym fixem (najwyżej jeden na zgłoszenie). */
export function locationFollowUps(bag: readonly BagItem[], fix: Fix | undefined, now: number): string[] {
  if (!fix || now - fix.ts > MAX_FIX_AGE) return [];
  // zamknięte (przez kogokolwiek) i już uzupełnione przeze mnie nie potrzebują pozycji
  const done = new Set<string>();
  for (const b of bag) {
    if (b.event.type === 'CLOSE' || (b.own && b.event.type === 'LOCATION_UPDATE')) {
      const r = refOf(b);
      if (r) done.add(r);
    }
  }
  return bag
    .filter((b) => {
      const e = b.event;
      if (!b.own || (e.type !== 'SOS' && e.type !== 'HAZARD') || e.data.noLocation !== true) return false;
      if (done.has(e.id)) return false;
      if (b.holdUntil !== undefined && b.holdUntil > now) return false; // trwa „Cofnij”: nic nie wychodzi
      return e.type === 'SOS' || fix.ts - e.ts <= HAZARD_FIX_WINDOW;
    })
    .map((b) => b.event.id);
}
