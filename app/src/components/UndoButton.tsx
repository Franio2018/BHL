// „Cofnij (5)”: przez 5 s nic nie wychodzi z telefonu (W-05.2, W-06.3). Czas liczy `holdUntil` z torby.
import { useState } from 'react';
import { mesh } from '../api/index.ts';
import { UNDO_MS } from '../api/mesh.ts';
import { useNow } from '../hooks.ts';
import { Icon } from './icons.tsx';

export function UndoButton({ id, holdUntil, onUndone }: { id: string; holdUntil?: number; onUndone: () => void }) {
  const now = useNow(250);
  const [busy, setBusy] = useState(false);
  if (!holdUntil || holdUntil <= now) return null;
  const left = Math.ceil((holdUntil - now) / 1000);
  return (
    <button
      className="btn outline wide tall"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const r = await mesh.cancel({ id });
        setBusy(false);
        if (r.ok) onUndone();
      }}
    >
      <Icon name="undo" size={30} />
      Cofnij ({left})
    </button>
  );
}

/** Odliczanie do końca okna „Cofnij” w pierścieniu (makieta 02). Pierścień ubywa razem z czasem. */
export function Countdown({ holdUntil, total = UNDO_MS }: { holdUntil?: number; total?: number }) {
  const now = useNow(250);
  if (!holdUntil || holdUntil <= now) return null;
  const leftMs = holdUntil - now;
  return (
    <div className="countdown" role="timer" aria-label={`Zostało ${Math.ceil(leftMs / 1000)} s na cofnięcie`}>
      <svg viewBox="0 0 100 100" aria-hidden>
        <circle className="countdown-track" cx="50" cy="50" r="44" />
        <circle className="countdown-left" cx="50" cy="50" r="44" pathLength="100" strokeDasharray={`${Math.min(100, (leftMs / total) * 100)} 100`} />
      </svg>
      <span>{Math.ceil(leftMs / 1000)}</span>
    </div>
  );
}
