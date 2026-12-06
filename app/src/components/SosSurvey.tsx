// Ankieta po SOS (W-49.1, INTERFEJS.md, pkt 3): trzy duże pytania, każde można pominąć.
// Każda odpowiedź od razu idzie jako osobne `SURVEY` z `ref` = id SOS; SOS na nią nie czeka.
// Pominięcie wszystkich pytań nie tworzy żadnego zdarzenia. „Dla kogo?” zostaje na telefonie
// (wyłącza czuwanie po SOS, N-24) i nie idzie w `SURVEY`.
// Układ z makiety 03: wszystkie trzy
// pytania na jednym ekranie; na każde jedna odpowiedź (wybrana zostaje podświetlona).
import { useEffect, useState } from 'react';
import { publishSurvey } from '../create.ts';
import { SOS_PEOPLE, SOS_WHAT } from '../labels.ts';
import type { SosFor } from '../vigil.ts';
import { getSosFor, setSosFor } from './Vigil.tsx';
import { Icon, SOS_WHAT_ICON } from './icons.tsx';

type Answers = { what?: string; people?: number; injured?: boolean };
type Q = keyof Answers;

export function SosSurvey({ sosId, onDone }: { sosId: string; onDone: () => void }) {
  const [given, setGiven] = useState<Answers>({});
  const [busy, setBusy] = useState<Q>();
  const [forWhom, setForWhom] = useState<SosFor | undefined>(() => getSosFor(sosId));
  const pickFor = (v: SosFor) => {
    if (forWhom) return;
    setSosFor(sosId, v);
    setForWhom(v);
  };

  const answer = async <K extends Q>(q: K, v: NonNullable<Answers[K]>) => {
    if (given[q] !== undefined || busy) return;
    setBusy(q);
    try {
      await publishSurvey(sosId, { [q]: v } as unknown as Parameters<typeof publishSurvey>[1]);
      setGiven((g) => ({ ...g, [q]: v }));
    } finally {
      setBusy(undefined);
    }
  };

  const all = forWhom !== undefined && given.what !== undefined && given.people !== undefined && given.injured !== undefined;
  useEffect(() => {
    if (all) onDone();
  }, [all, onDone]);

  const some = forWhom !== undefined || Object.keys(given).length > 0;
  const cls = (q: Q, picked: boolean, tone = 'on') => (picked ? `picked ${tone}` : given[q] !== undefined ? 'dimmed' : '');

  return (
    <section className="survey" aria-label="Ankieta po SOS">
      <div className="banner sos slim" role="status">
        <span className="sos-chip">SOS</span>
        <span>SOS nadawane · możesz pominąć pytania</span>
      </div>
      <h2>Dla kogo?</h2>
      <div className="choice-row two">
        {(
          [
            ['self', 'Dla mnie'],
            ['other', 'Dla kogoś obok'],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            className={`btn outline-soft tall ${forWhom === v ? 'picked on' : forWhom !== undefined ? 'dimmed' : ''}`}
            disabled={forWhom !== undefined && forWhom !== v}
            aria-pressed={forWhom === v}
            onClick={() => pickFor(v)}
          >
            {label}
          </button>
        ))}
      </div>
      <h2>Co się stało?</h2>
      <div className="grid grid-3">
        {SOS_WHAT.map((w) => (
          <button
            key={w.code}
            className={`tile small ${cls('what', given.what === w.code)}`}
            disabled={busy === 'what' || (given.what !== undefined && given.what !== w.code)}
            aria-pressed={given.what === w.code}
            onClick={() => answer('what', w.code)}
          >
            <Icon name={SOS_WHAT_ICON[w.code]!.name} tone={SOS_WHAT_ICON[w.code]!.tone} size={40} />
            {w.label}
          </button>
        ))}
      </div>
      <h2>Ile osób?</h2>
      <div className="choice-row four">
        {SOS_PEOPLE.map((p) => (
          <button
            key={p.value}
            className={`btn outline-soft tall ${cls('people', given.people === p.value)}`}
            disabled={busy === 'people' || (given.people !== undefined && given.people !== p.value)}
            aria-pressed={given.people === p.value}
            onClick={() => answer('people', p.value)}
          >
            {p.label}
          </button>
        ))}
      </div>
      <h2>Czy ktoś jest ranny?</h2>
      <div className="choice-row two">
        <button
          className={`btn tall ${given.injured === true ? 'danger picked' : given.injured === false ? 'outline-soft dimmed' : 'danger'}`}
          disabled={busy === 'injured' || given.injured === false}
          aria-pressed={given.injured === true}
          onClick={() => answer('injured', true)}
        >
          Tak
        </button>
        <button
          className={`btn outline-soft tall ${cls('injured', given.injured === false)}`}
          disabled={busy === 'injured' || given.injured === true}
          aria-pressed={given.injured === false}
          onClick={() => answer('injured', false)}
        >
          Nie
        </button>
      </div>
      <div className="spacer" />
      <button className="btn outline wide tall" disabled={busy !== undefined} onClick={onDone}>
        {some ? 'Gotowe' : 'Pomiń'}
      </button>
    </section>
  );
}
