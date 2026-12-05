// Ankieta po SOS (W-49.1, INTERFEJS.md, pkt 3): trzy duże pytania, każde można pominąć.
// Każda odpowiedź od razu idzie jako osobne `SURVEY` z `ref` = id SOS; SOS na nią nie czeka.
// Pominięcie wszystkich pytań nie tworzy żadnego zdarzenia.
import { useState } from 'react';
import { publishSurvey } from '../create.ts';
import { SOS_PEOPLE, SOS_WHAT } from '../labels.ts';

const QUESTIONS = ['what', 'people', 'injured'] as const;
type Q = (typeof QUESTIONS)[number];

export function SosSurvey({ sosId, onDone }: { sosId: string; onDone: () => void }) {
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const q: Q = QUESTIONS[i]!;

  const next = () => (i + 1 < QUESTIONS.length ? setI(i + 1) : onDone());
  const answer = async (a: Parameters<typeof publishSurvey>[1]) => {
    setBusy(true);
    try {
      await publishSurvey(sosId, a);
    } finally {
      setBusy(false);
      next();
    }
  };

  return (
    <section className="survey" aria-label="Ankieta po SOS">
      <p className="muted">
        Twoje SOS już jest nadawane. Pytanie {i + 1} z 3, możesz pominąć.
      </p>
      {q === 'what' && (
        <>
          <h2>Co się stało?</h2>
          <div className="grid">
            {SOS_WHAT.map((w) => (
              <button key={w.code} className="tile" disabled={busy} onClick={() => answer({ what: w.code })}>
                <span className="tile-icon">{w.icon}</span>
                {w.label}
              </button>
            ))}
          </div>
        </>
      )}
      {q === 'people' && (
        <>
          <h2>Ile osób potrzebuje pomocy?</h2>
          <div className="choice-row">
            {SOS_PEOPLE.map((p) => (
              <button key={p.value} className="btn tall" disabled={busy} onClick={() => answer({ people: p.value })}>
                {p.label}
              </button>
            ))}
          </div>
        </>
      )}
      {q === 'injured' && (
        <>
          <h2>Czy ktoś jest ranny?</h2>
          <div className="choice-row">
            <button className="btn tall danger" disabled={busy} onClick={() => answer({ injured: true })}>
              Tak
            </button>
            <button className="btn tall" disabled={busy} onClick={() => answer({ injured: false })}>
              Nie
            </button>
          </div>
        </>
      )}
      <button className="btn wide" disabled={busy} onClick={next}>
        Pomiń
      </button>
    </section>
  );
}
