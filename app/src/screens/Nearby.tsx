// Mapa: woda, prąd, schronienie (W-12.1) i zgłoszenia w okolicy. Cudze zgłoszenia mają znaczek
// „📡 z sieci telefonów, N przeskoków” (W-12.2), własne nie.
import { useState } from 'react';
import { credibilityText, POINT_KINDS, type PointKind } from '@iskra/core';
import type { Nav } from '../App.tsx';
import { publishDeny, vibrate } from '../create.ts';
import { PhoneMap } from '../components/PhoneMap.tsx';
import { PointCard } from '../components/PointCard.tsx';
import { useIncidents, useMesh, useMyFix, useNow, usePoints } from '../hooks.ts';
import { ago, CATEGORY, POINT_KIND } from '../labels.ts';
import { parseHidden, uncertainty, visiblePoints } from '../mapview.ts';
import { prefs } from '../prefs.ts';
import { meshBadge, type PhoneIncident } from '../situation.ts';

const LABEL_ICON = { verified: '✅', uncertain: '❔', false_alarm: '⚠️' } as const;

export function Nearby({ nav }: { nav: Nav }) {
  const { bag, snapshots } = useMesh();
  const list = useIncidents(bag, snapshots);
  const all = usePoints(bag, snapshots);
  const now = useNow(30_000);
  const me = useMyFix();
  const [hidden, setHidden] = useState(() => parseHidden(prefs.get('hiddenKinds')));
  const pts = visiblePoints(all, hidden);
  const toggle = (k: PointKind) => {
    const next = new Set(hidden);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    prefs.set('hiddenKinds', JSON.stringify([...next])); // wybór przetrwa restart (W-12.4)
    setHidden(next);
  };
  const sorted = [...list].sort((a, b) => b.lastTs - a.lastTs);

  return (
    <main className="screen map-screen">
      <div className="filters" role="group" aria-label="Pokaż punkty">
        {POINT_KINDS.map((k) => (
          <button key={k} className={`chip ${hidden.has(k) ? '' : 'on'}`} aria-pressed={!hidden.has(k)} onClick={() => toggle(k)}>
            {POINT_KIND[k].icon} {POINT_KIND[k].label}
          </button>
        ))}
      </div>
      <PhoneMap points={pts} incidents={list} now={now} me={me} />
      <h2>💧 Woda · ⚡ prąd · 🏠 schronienie</h2>
      <ul className="list">
        {pts.map((p) => (
          <li key={p.id}>
            <PointCard p={p} now={now} />
          </li>
        ))}
      </ul>
      <h2>Zgłoszenia w okolicy</h2>
      {sorted.length === 0 && <p className="muted">Na razie nikt nic nie zgłosił.</p>}
      <ul className="list">
        {sorted.map((i) => (
          <IncidentRow key={i.id} i={i} now={now} />
        ))}
      </ul>
      <button className="btn wide" onClick={() => nav({ name: 'home' })}>
        ← Ekran główny
      </button>
    </main>
  );
}

function IncidentRow({ i, now }: { i: PhoneIncident; now: number }) {
  const c = CATEGORY[i.category];
  return (
    <li className="card">
      <div className="row">
        <strong>
          {c.icon} {c.label}
          {i.injured && ' · 🩹 ranni'}
        </strong>
        <span className="muted">{ago(now - i.lastTs)}</span>
      </div>
      <div>
        {LABEL_ICON[i.label]} {credibilityText(i)}
        {i.mine && <span className="tag">moje</span>}
      </div>
      {i.fromMesh && i.foreignHops !== undefined && <div className="badge">{meshBadge(i.foreignHops)}</div>}
      {!i.pos && <div className="muted">miejsce nieznane</div>}
      {i.pos && uncertainty(i.pos, now).lastSeen && <div className="muted">📍 {uncertainty(i.pos, now).lastSeen}</div>}
      <DenyButton i={i} />
    </li>
  );
}

/** „Już nieaktualne” (W-07.2): tylko przy cudzym zgłoszeniu, raz na incydent. */
function DenyButton({ i }: { i: PhoneIncident }) {
  const [busy, setBusy] = useState(false);
  if (i.mine) return null;
  if (i.deniedByMe) return <div className="muted">✓ Oznaczyłeś jako już nieaktualne</div>;
  return (
    <button
      className="btn deny"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await publishDeny(i.id); // zapis w torbie; stan odświeży się z torby
          vibrate(60);
        } finally {
          setBusy(false);
        }
      }}
    >
      🚫 Już nieaktualne
    </button>
  );
}
