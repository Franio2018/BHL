// Lista „Moje” ze statusem (W-06.6, INTERFEJS.md, pkt 4) i „To była pomyłka” (W-10.1).
import type { Nav } from '../App.tsx';
import { CloseButtons } from '../components/CloseButtons.tsx';
import { useMesh, useMyReports, useNow } from '../hooks.ts';
import { CATEGORY, hhmm } from '../labels.ts';
import { statusText } from '../situation.ts';
import type { HazardCategory } from '@iskra/core';

export function Mine({ nav }: { nav: Nav }) {
  const { bag, snapshots } = useMesh();
  const now = useNow(1000);
  const list = useMyReports(bag, now, snapshots);
  return (
    <main className="screen">
      <h1>📋 Moje zgłoszenia</h1>
      {list.length === 0 && <p className="muted">Nic jeszcze nie zgłosiłeś.</p>}
      <ul className="list">
        {list.map((r) => {
          const e = r.item.event;
          const c = r.kind === 'HAZARD' ? CATEGORY[e.data.category as HazardCategory] : undefined;
          return (
            <li key={e.id}>
              <button className={`card card-btn status-${r.status}`} onClick={() => r.kind === 'SOS' && nav({ name: 'sos', id: e.id })}>
                <div className="row">
                  <strong>{c ? `${c.icon} ${c.label}` : '🆘 SOS'}</strong>
                  <span className="muted">{hhmm(e.ts)}</span>
                </div>
                <div>{statusText(r)}</div>
              </button>
              {r.kind === 'HAZARD' && r.status !== 'held' && r.status !== 'closed' && <CloseButtons id={e.id} reasons={['mistake']} />}
            </li>
          );
        })}
      </ul>
      <div className="spacer" />
      <button className="btn wide" onClick={() => nav({ name: 'home' })}>
        ← Ekran główny
      </button>
    </main>
  );
}
