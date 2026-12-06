// Mapa: woda, prąd, schronienie (W-12.1) i zgłoszenia w okolicy. Cudze zgłoszenia mają znaczek
// „📡 z sieci telefonów, N przeskoków” (W-12.2), własne nie. Układ z makiety 08: filtry, mapa, karta „W pobliżu”.
import { useState } from 'react';
import { credibilityText, POINT_KINDS, type PointKind } from '@iskra/core';
import type { Nav } from '../App.tsx';
import { publishDeny, vibrate } from '../create.ts';
import { CATEGORY_ICON, Icon, POINT_ICON } from '../components/icons.tsx';
import { Page } from '../components/Page.tsx';
import { PhoneMap } from '../components/PhoneMap.tsx';
import { PointCard } from '../components/PointCard.tsx';
import { useIncidents, useMesh, useMyFix, useNow, usePoints } from '../hooks.ts';
import { ago, CATEGORY, POINT_KIND } from '../labels.ts';
import { distanceText, parseHidden, uncertainty, visiblePoints } from '../mapview.ts';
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
    <Page nav={nav} title="Mapa" tab="map" className="map-screen">
      <div className="filters" role="group" aria-label="Pokaż punkty">
        {POINT_KINDS.map((k) => (
          <button key={k} className={`chip ${hidden.has(k) ? '' : 'on'}`} aria-pressed={!hidden.has(k)} onClick={() => toggle(k)}>
            <Icon name={POINT_ICON[k].name} tone={POINT_ICON[k].tone} size={22} />
            {POINT_KIND[k].label}
          </button>
        ))}
      </div>
      <PhoneMap points={pts} incidents={list} now={now} me={me} />
      <section className="card rows sheet" aria-label="W pobliżu">
        <h2 className="rows-title">W pobliżu</h2>
        <h3 className="rows-sub">Woda · prąd · schronienie</h3>
        {pts.length === 0 && <p className="muted row-item">Brak punktów do pokazania.</p>}
        <ul className="list-rows">
          {pts.map((p) => (
            <li key={p.id}>
              <PointCard p={p} now={now} asRow distance={distanceText(me, p.pos)} />
            </li>
          ))}
        </ul>
        <h3 className="rows-sub">Zgłoszenia w okolicy</h3>
        {sorted.length === 0 && <p className="muted row-item">Na razie nikt nic nie zgłosił.</p>}
        <ul className="list-rows">
          {sorted.map((i) => (
            <IncidentRow key={i.id} i={i} now={now} />
          ))}
        </ul>
      </section>
    </Page>
  );
}

function IncidentRow({ i, now }: { i: PhoneIncident; now: number }) {
  const c = CATEGORY[i.category];
  return (
    <li className="row-item tall-row">
      <Icon name={CATEGORY_ICON[i.category].name} tone={CATEGORY_ICON[i.category].tone} size={36} />
      <div className="row-main">
        <div className="row-title">
          <strong>
            {c.label}
            {i.injured && ' · 🩹 ranni'}
          </strong>
          <span className="sub nowrap">{ago(now - i.lastTs)}</span>
        </div>
        <div>
          {LABEL_ICON[i.label]} {credibilityText(i)}
          {i.mine && <span className="tag">moje</span>}
        </div>
        {i.fromMesh && i.foreignHops !== undefined && (
          <div className="badge">
            <Icon name="antenna" size={18} />
            {meshBadge(i.foreignHops).replace(/^📡\s*/, '')}
          </div>
        )}
        {!i.pos && <div className="sub">miejsce nieznane</div>}
        {i.pos && uncertainty(i.pos, now).lastSeen && <div className="sub">📍 {uncertainty(i.pos, now).lastSeen}</div>}
        <DenyButton i={i} />
      </div>
    </li>
  );
}

/** „Już nieaktualne” (W-07.2): tylko przy cudzym zgłoszeniu, raz na incydent. */
function DenyButton({ i }: { i: PhoneIncident }) {
  const [busy, setBusy] = useState(false);
  if (i.mine) return null;
  if (i.deniedByMe) return <div className="sub">✓ Oznaczyłeś jako już nieaktualne</div>;
  return (
    <button
      className="btn outline deny"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await publishDeny(i.id); // zapis w torbie; stan odświeży się z torby
          vibrate(100);
        } finally {
          setBusy(false);
        }
      }}
    >
      <Icon name="deny" size={22} />
      Już nieaktualne
    </button>
  );
}
