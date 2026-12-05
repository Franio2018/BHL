// „Jestem bezpieczny” / „To była pomyłka” (W-10.1): CLOSE {ref, reason} od autora zgłoszenia.
// Dwa kroki („Na pewno?”), bo zamknięcie zdejmuje zgłoszenie z panelu sztabu.
import { useState } from 'react';
import { publishClose } from '../create.ts';

const LABEL = { safe: '✓ Jestem bezpieczny', mistake: '✕ To była pomyłka' } as const;
type Reason = keyof typeof LABEL;

export function CloseButtons({ id, reasons }: { id: string; reasons: readonly Reason[] }) {
  const [ask, setAsk] = useState<Reason>();
  const [busy, setBusy] = useState(false);

  if (ask) {
    return (
      <section className="panel confirm" aria-label="Potwierdź zamknięcie">
        <p className="lead">
          {ask === 'safe' ? 'Na pewno? Sztab przestanie szukać pomocy dla ciebie.' : 'Na pewno? Zgłoszenie zniknie z panelu sztabu.'}
        </p>
        <div className="choice-row">
          <button
            className="btn tall primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await publishClose(id, ask);
              } finally {
                setBusy(false);
                setAsk(undefined);
              }
            }}
          >
            Tak, zamknij
          </button>
          <button className="btn tall" disabled={busy} onClick={() => setAsk(undefined)}>
            Nie
          </button>
        </div>
      </section>
    );
  }
  return (
    <>
      {reasons.map((r) => (
        <button key={r} className={`btn wide ${r === 'safe' ? 'ok' : ''}`} onClick={() => setAsk(r)}>
          {LABEL[r]}
        </button>
      ))}
    </>
  );
}
