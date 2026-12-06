// Czuwanie po własnym SOS (N-24, UC-13). `VigilGuard` działa na każdym ekranie: co 3 min pyta
// „Czy jesteś przytomny?”, po 60 s bez reakcji włącza alarm (dźwięk, latarka, jasny ekran).
// Każde dotknięcie ekranu albo przycisk głośności zeruje licznik. Funkcja wyłącznie lokalna:
// nie tworzy zdarzeń i niczego nie wysyła.
import { useEffect, useSyncExternalStore } from 'react';
import { alarm } from '../alarm.ts';
import { mesh } from '../api/index.ts';
import { vibrate } from '../create.ts';
import { useMesh, useMyReports, useNow } from '../hooks.ts';
import { prefs } from '../prefs.ts';
import { BEEP_PATTERN, torchPattern, vigilPhase, vigilRemaining, vigilSos, type SosFor, type VigilPhase } from '../vigil.ts';

/** Ostatnia reakcja użytkownika i SOS, nad którym czuwamy (wspólne dla strażnika i ekranu SOS). */
const store = { lastAck: Date.now(), sosId: undefined as string | undefined, listeners: new Set<() => void>() };
const subscribe = (fn: () => void) => {
  store.listeners.add(fn);
  return () => store.listeners.delete(fn);
};
const emit = () => store.listeners.forEach((f) => f());

/** „Jestem przytomny”: zeruje licznik czuwania. */
export function vigilAck(): void {
  store.lastAck = Date.now();
  emit();
}

export const vigilEnabled = () => prefs.get('vigil.off') !== '1';

/** „Dla kogo?” z ankiety SOS: tylko w ustawieniach UI telefonu, nie w zdarzeniu. */
const sosForKey = (id: string) => `sosFor.${id.slice(0, 16)}`;
export const getSosFor = (id: string) => (prefs.get(sosForKey(id)) as SosFor | null) ?? undefined;
export function setSosFor(id: string, v: SosFor): void {
  prefs.set(sosForKey(id), v);
  vigilAck(); // odśwież strażnika od razu
}

export function setVigilEnabled(on: boolean): void {
  prefs.set('vigil.off', on ? '0' : '1');
  vigilAck();
}

/** Faza czuwania i ile zostało do następnej (dla ekranu SOS i strażnika). */
export function useVigil(): { phase: VigilPhase; remaining: number; sosId?: string } {
  const { bag, snapshots } = useMesh();
  const now = useNow(1_000);
  const mine = useMyReports(bag, now, snapshots);
  const lastAck = useSyncExternalStore(subscribe, () => store.lastAck);
  const sos = vigilEnabled() ? vigilSos(mine, getSosFor) : undefined;
  const sosId = sos?.item.event.id;

  // Nowe SOS: czuwanie startuje od teraz.
  useEffect(() => {
    if (sosId !== store.sosId) {
      store.sosId = sosId;
      vigilAck();
    }
  }, [sosId]);

  const t = Math.max(now, lastAck);
  const phase = vigilPhase(sosId !== undefined && sosId === store.sosId, lastAck, t);
  return { phase, remaining: vigilRemaining(phase, lastAck, t), sosId };
}

export function VigilGuard() {
  const { phase } = useVigil();
  const on = phase !== 'off';

  // Dotknięcie gdziekolwiek i przycisk głośności = „jestem przytomny”.
  useEffect(() => {
    if (!on) return;
    const ack = () => vigilAck();
    document.addEventListener('pointerdown', ack, true);
    const h = alarm.addListener('volumeKey', ack);
    return () => {
      document.removeEventListener('pointerdown', ack, true);
      void h.then((x) => x.remove()).catch(() => undefined);
    };
  }, [on]);

  // Prośba: wibracja od razu i co 10 s.
  useEffect(() => {
    if (phase !== 'asking') return;
    const buzz = () => vibrate([500, 250, 500, 250, 500]);
    buzz();
    const t = setInterval(buzz, 10_000);
    return () => clearInterval(t);
  }, [phase]);

  // Alarm: dźwięk, latarka, pełna jasność; wyłączany przy każdej zmianie fazy.
  useEffect(() => {
    if (phase !== 'alarm') return;
    let alive = true;
    void mesh
      .battery()
      .catch(() => undefined)
      .then(async (b) => {
        if (!alive) return;
        await alarm.start({ torch: torchPattern(b), beep: BEEP_PATTERN });
        if (!alive) await alarm.stop(); // reakcja przyszła, zanim alarm zdążył ruszyć
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      void alarm.stop().catch(() => undefined);
    };
  }, [phase]);

  if (phase === 'asking') {
    return (
      <div className="vigil-ask" role="alertdialog" aria-label="Czy jesteś przytomny?">
        <p className="vigil-big">Czy jesteś przytomny?</p>
        <p className="lead">Dotknij ekranu albo naciśnij przycisk głośności.</p>
        <button className="btn ok wide vigil-btn" onClick={vigilAck}>
          ✓ Jestem przytomny
        </button>
      </div>
    );
  }
  if (phase === 'alarm') {
    return (
      <button className="vigil-alarm" onClick={vigilAck} aria-label="Wyłącz alarm">
        <span className="vigil-big">🆘 TU JEST OSOBA POTRZEBUJĄCA POMOCY</span>
        <span className="lead">Dotknij, aby wyłączyć alarm</span>
      </button>
    );
  }
  return null;
}

/** Panel na ekranie SOS: licznik czuwania i przycisk „Jestem przytomny”. */
export function VigilPanel() {
  const { phase, remaining } = useVigil();
  if (phase !== 'watching') return null;
  const s = Math.ceil(remaining / 1000);
  return (
    <section className="card vigil-panel" aria-label="Czuwanie">
      <p className="muted">
        Czuwanie: pytanie o przytomność za {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}. Bez odpowiedzi
        telefon zacznie piszczeć i świecić.
      </p>
      <button className="btn ok wide" onClick={vigilAck}>
        ✓ Jestem przytomny
      </button>
    </section>
  );
}
