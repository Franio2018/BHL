// „Zgłaszam”: siatka 2×3, zapis od razu po dotknięciu kafelka (W-06.1); potem „🩹 Są ranni” i „Cofnij (5)”.
import { useState } from 'react';
import { toHex, type HazardCategory } from '@iskra/core';
import type { Nav } from '../App.tsx';
import { UndoButton } from '../components/UndoButton.tsx';
import { publishHazard, publishInjured, vibrate } from '../create.ts';
import { useIncidents, useMesh } from '../hooks.ts';
import { CATEGORY, CATEGORY_ORDER } from '../labels.ts';
import { confirmsExisting, persons } from '../situation.ts';

export function Report({ nav }: { nav: Nav }) {
  const [busy, setBusy] = useState(false);
  return (
    <main className="screen">
      <h1>⚠️ Co widzisz?</h1>
      <div className="grid">
        {CATEGORY_ORDER.map((c) => (
          <button
            key={c}
            className="tile"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const id = await publishHazard(c); // zapis przed pokazaniem sukcesu
                vibrate(60);
                nav({ name: 'reported', id, category: c });
              } finally {
                setBusy(false);
              }
            }}
          >
            <span className="tile-icon">{CATEGORY[c].icon}</span>
            <span>{CATEGORY[c].label}</span>
          </button>
        ))}
      </div>
      <button className="btn wide" onClick={() => nav({ name: 'home' })}>
        ← Wróć
      </button>
    </main>
  );
}

export function Reported({ id, category, nav }: { id: string; category: HazardCategory; nav: Nav }) {
  const { bag, snapshots } = useMesh();
  const list = useIncidents(bag, snapshots);
  const confirms = confirmsExisting(list, id);
  const item = bag.find((b) => b.event.id === id);
  const injured = bag.some((b) => b.own && b.event.type === 'SURVEY' && b.event.data.injured === true && b.event.data.ref instanceof Uint8Array && toHex(b.event.data.ref) === id);
  const [busy, setBusy] = useState(false);

  return (
    <main className="screen">
      <h1 className="ok-text">
        ✓ Zgłoszono: {CATEGORY[category].icon} {CATEGORY[category].label}
      </h1>
      {confirms && (
        <p className="panel lead" role="status">
          To zdarzenie już zgłoszono ({persons(confirms)}). Twoje zgłoszenie je potwierdza.
        </p>
      )}
      {injured ? (
        <p className="lead">🩹 Dodano: są ranni. Zgłoszenie idzie jako pilne.</p>
      ) : (
        <button
          className="btn danger wide tall"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await publishInjured(id);
              vibrate(60);
            } finally {
              setBusy(false);
            }
          }}
        >
          🩹 SĄ RANNI
        </button>
      )}
      {item && <UndoButton id={id} holdUntil={item.holdUntil} onUndone={() => nav({ name: 'home', notice: 'Zgłoszenie cofnięte.' })} />}
      <div className="spacer" />
      <button className="btn wide" onClick={() => nav({ name: 'home' })}>
        ← Ekran główny
      </button>
    </main>
  );
}

