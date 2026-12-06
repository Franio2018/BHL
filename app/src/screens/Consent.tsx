// Kreator zgód (W-01.4, INTERFEJS.md, pkt 1). Zgody po kolei, każda z jednym zdaniem „po co”.
// Same okna systemowe pokazuje wtyczka (Kotlin, A2); tu kolejność, teksty i co dalej po odmowie.
import { useEffect, useState } from 'react';
import { mesh } from '../api/index.ts';
import type { PermissionsState } from '../api/mesh.ts';
import { Call112 } from '../components/Call112.tsx';
import { Icon } from '../components/icons.tsx';
import { isSamsung, pendingSteps, SAMSUNG_STEPS, type ConsentStep } from '../consent.ts';
import { plural } from '../labels.ts';

export function Consent({ onDone }: { onDone: () => void }) {
  const [queue, setQueue] = useState<ConsentStep[]>();
  const [index, setIndex] = useState(0);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);

  // kroki ustalane raz, na początku: zgody już dane pomijamy
  useEffect(() => {
    void mesh.permissions().then((p: PermissionsState) => setQueue(pendingSteps(p, new Set())));
  }, []);

  const step = queue?.[index];
  useEffect(() => {
    if (started && queue && !step) onDone();
  }, [started, queue, step, onDone]);

  const next = () => {
    setDenied(false);
    setIndex((i) => i + 1);
  };

  const ask = async (s: ConsentStep) => {
    setBusy(true);
    try {
      const p = await mesh.requestPermissions({ kinds: [s.kind] });
      if (p[s.kind] === 'granted' || s.optional) next();
      else setDenied(true);
    } finally {
      setBusy(false);
    }
  };

  if (!started || !step) {
    return (
      <main className="screen consent">
        <Call112 />
        <h1 className="logo">
          <Icon name="bolt" size={34} tone="sos" />
          ISKRA 2.0
        </h1>
        <p className="lead">ISKRA przekazuje zgłoszenia między telefonami bez internetu. Twój telefon pomaga innym, nawet gdy leży w kieszeni.</p>
        {queue && queue.length > 0 && (
          <p>
            Poprosimy cię o {queue.length === 1 ? 'jedną zgodę' : `${queue.length} ${plural(queue.length, 'zgodę', 'zgody', 'zgód')}`}. Przy każdej powiemy, po co.
          </p>
        )}
        <div className="spacer" />
        <div className="consent-actions">
          <button className="btn primary wide tall" disabled={!queue} onClick={() => (queue?.length ? setStarted(true) : onDone())}>
            {queue?.length === 0 ? 'Zaczynamy' : 'Dalej'}
          </button>
        </div>
      </main>
    );
  }

  const samsung = step.kind === 'battery' && isSamsung(navigator.userAgent);
  return (
    <main className="screen consent">
      <Call112 />
      <p className="muted">
        Krok {index + 1} z {queue!.length}
      </p>
      <h1>
        {step.icon} {step.title}
      </h1>
      <p className="lead">Po co: {step.why}.</p>
      {samsung && (
        <div className="card">
          <strong>Na Samsungu zrób też:</strong>
          <ol className="steps">
            {SAMSUNG_STEPS.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ol>
        </div>
      )}
      {denied && step.ifDenied && (
        <p className="warn" role="alert">
          {step.ifDenied}
        </p>
      )}
      <div className="spacer" />
      {/* przyciski przyklejone u dołu: na niskim ekranie (Galaxy A3) widać je bez przewijania */}
      <div className="consent-actions">
        <button className="btn primary wide tall" disabled={busy} onClick={() => ask(step)}>
          {denied ? 'Spróbuj jeszcze raz' : 'Zezwól'}
        </button>
        {(step.optional || denied) && (
          <button className="btn outline wide" disabled={busy} onClick={next}>
            {step.optional ? 'Pomiń' : 'Dalej bez tej zgody'}
          </button>
        )}
      </div>
    </main>
  );
}
