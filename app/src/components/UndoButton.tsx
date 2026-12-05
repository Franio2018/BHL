// „Cofnij (5)”: przez 5 s nic nie wychodzi z telefonu (W-05.2, W-06.3). Czas liczy `holdUntil` z torby.
import { useState } from 'react';
import { mesh } from '../api/index.ts';
import { useNow } from '../hooks.ts';

export function UndoButton({ id, holdUntil, onUndone }: { id: string; holdUntil?: number; onUndone: () => void }) {
  const now = useNow(250);
  const [busy, setBusy] = useState(false);
  if (!holdUntil || holdUntil <= now) return null;
  const left = Math.ceil((holdUntil - now) / 1000);
  return (
    <button
      className="btn wide"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const r = await mesh.cancel({ id });
        setBusy(false);
        if (r.ok) onUndone();
      }}
    >
      ↩ Cofnij ({left})
    </button>
  );
}
