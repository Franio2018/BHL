// „Zgłaszam”: siatka 2×3, zapis od razu po dotknięciu kafelka (W-06.1); potem „🩹 Są ranni” i „Cofnij (5)”.
// Układ z makiet 06 i 07.
import { useState } from 'react';
import { toHex, type HazardCategory } from '@iskra/core';
import type { Nav } from '../App.tsx';
import { CATEGORY_ICON, Icon } from '../components/icons.tsx';
import { Page } from '../components/Page.tsx';
import { UndoButton } from '../components/UndoButton.tsx';
import { publishHazard, publishInjured, vibrate } from '../create.ts';
import { useIncidents, useMesh } from '../hooks.ts';
import { CATEGORY, CATEGORY_ORDER } from '../labels.ts';
import { confirmsExisting, persons } from '../situation.ts';

export function Report({ nav }: { nav: Nav }) {
  const [busy, setBusy] = useState(false);
  return (
    <Page nav={nav} title="Co widzisz?">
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
                vibrate(100);
                nav({ name: 'reported', id, category: c });
              } finally {
                setBusy(false);
              }
            }}
          >
            <Icon name={CATEGORY_ICON[c].name} tone={CATEGORY_ICON[c].tone} size={64} />
            <span>{CATEGORY[c].label}</span>
          </button>
        ))}
      </div>
      <p className="hint">Dotknij, aby od razu zgłosić</p>
    </Page>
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
    <Page nav={nav} title="Zgłoszono" className="center">
      <div className="hero-disc ok" aria-hidden>
        <Icon name="check" size={88} />
      </div>
      <h2 className="reported" role="status">
        <Icon name={CATEGORY_ICON[category].name} tone={CATEGORY_ICON[category].tone} size={72} />
        <span>
          <span className="reported-pre">Zgłoszono:</span>
          <span className="reported-what">{CATEGORY[category].label}</span>
        </span>
      </h2>
      {injured ? (
        <p className="card lead with-icon">
          <Icon name="cross" size={28} tone="sos" />
          <span>Dodano: są ranni. Zgłoszenie idzie jako pilne.</span>
        </p>
      ) : (
        <button
          className="btn danger wide tall big-text"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await publishInjured(id);
              vibrate(100);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Icon name="cross" size={34} />
          SĄ RANNI
        </button>
      )}
      {item && <UndoButton id={id} holdUntil={item.holdUntil} onUndone={() => nav({ name: 'home', notice: 'Zgłoszenie cofnięte.' })} />}
      {confirms && (
        <p className="card with-icon" role="status">
          <Icon name="info" size={36} tone="map" />
          <span>To zdarzenie już zgłoszono ({persons(confirms)}). Twoje zgłoszenie je potwierdza.</span>
        </p>
      )}
      <div className="spacer" />
      <button className="btn outline wide" onClick={() => nav({ name: 'home' })}>
        <Icon name="home" size={26} />
        Ekran główny
      </button>
    </Page>
  );
}
