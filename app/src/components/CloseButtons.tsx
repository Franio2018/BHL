// „Jestem bezpieczny” / „To była pomyłka” (W-10.1): CLOSE {ref, reason} od autora zgłoszenia.
// Dwa kroki („Na pewno?”), bo zamknięcie zdejmuje zgłoszenie z panelu sztabu.
import { useState } from 'react';
import { publishClose } from '../create.ts';
import { Icon, type IconName } from './icons.tsx';

const LABEL = { safe: 'Jestem bezpieczny', mistake: 'To była pomyłka' } as const;
const ICON: Record<Reason, IconName> = { safe: 'shield', mistake: 'deny' };
type Reason = keyof typeof LABEL;

export function CloseButtons({ id, reasons }: { id: string; reasons: readonly Reason[] }) {
  const [ask, setAsk] = useState<Reason>();
  const [busy, setBusy] = useState(false);

  if (ask) {
    return (
      <section className="card confirm" aria-label="Potwierdź zamknięcie">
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
          <button className="btn tall outline" disabled={busy} onClick={() => setAsk(undefined)}>
            Nie
          </button>
        </div>
      </section>
    );
  }
  return (
    <>
      {reasons.map((r) => (
        <button key={r} className="btn outline wide tall" onClick={() => setAsk(r)}>
          <Icon name={ICON[r]} size={30} />
          {LABEL[r]}
        </button>
      ))}
    </>
  );
}
