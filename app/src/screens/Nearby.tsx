// Mapa: woda, prąd, schronienie (W-12.1) i zgłoszenia w okolicy. Cudze zgłoszenia mają znaczek
// „📡 z sieci telefonów, N przeskoków” (W-12.2), własne nie.
import { credibilityText } from '@iskra/core';
import type { Nav } from '../App.tsx';
import { PhoneMap } from '../components/PhoneMap.tsx';
import { PointCard } from '../components/PointCard.tsx';
import { useIncidents, useMesh, useNow, usePoints } from '../hooks.ts';
import { ago, CATEGORY } from '../labels.ts';
import { meshBadge, type PhoneIncident } from '../situation.ts';

const LABEL_ICON = { verified: '✅', uncertain: '❔', false_alarm: '⚠️' } as const;

export function Nearby({ nav }: { nav: Nav }) {
  const { bag } = useMesh();
  const list = useIncidents(bag);
  const pts = usePoints(bag);
  const now = useNow(30_000);
  const sorted = [...list].sort((a, b) => b.lastTs - a.lastTs);

  return (
    <main className="screen map-screen">
      <PhoneMap points={pts} incidents={list} />
      <h2>💧 Woda · ⚡ prąd · 🏠 schronienie</h2>
      <ul className="list">
        {pts.map((p) => (
          <li key={p.id}>
            <PointCard p={p} />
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
    </li>
  );
}
