// „🚑 Ekipa w drodze” na każdym ekranie, z wibracją, gdy przyjdzie nowy przydział do mojego
// zgłoszenia (W-15.2). Pokazane przydziały pamiętamy, żeby nie wibrować po restarcie.
import { useEffect, useState } from 'react';
import type { Nav } from '../App.tsx';
import { vibrate } from '../create.ts';
import { useMesh, useMyReports, useNow } from '../hooks.ts';
import { hhmm } from '../labels.ts';
import { prefs } from '../prefs.ts';
import type { MyReport } from '../situation.ts';
import { Icon } from './icons.tsx';

export function AssignAlert({ nav }: { nav: Nav }) {
  const { bag, snapshots } = useMesh();
  const now = useNow(5_000);
  const mine = useMyReports(bag, now, snapshots);
  const [shown, setShown] = useState<MyReport>();

  useEffect(() => {
    const seen = new Set<string>(JSON.parse(prefs.get('seenAssign') ?? '[]'));
    const fresh = mine.find((r) => r.assigned && !seen.has(r.assigned.id));
    if (!fresh) return;
    seen.add(fresh.assigned!.id);
    prefs.set('seenAssign', JSON.stringify([...seen]));
    vibrate([300, 150, 300, 150, 600]);
    setShown(fresh);
  }, [mine]);

  if (!shown) return null;
  return (
    <div className="alert assigned-alert" role="alert">
      <div className="banner ok">
        <Icon name="ambulance" size={56} />
        <span className="banner-text">
          <strong>EKIPA W DRODZE</strong>
          <span>
            {shown.assigned!.teamName} · {hhmm(shown.assigned!.at)}
          </span>
        </span>
      </div>
      <div className="choice-row two">
        <button
          className="btn ok tall"
          onClick={() => {
            setShown(undefined);
            nav(shown.kind === 'SOS' ? { name: 'sos', id: shown.item.event.id } : { name: 'mine' });
          }}
        >
          Pokaż
        </button>
        <button className="btn outline tall" onClick={() => setShown(undefined)}>
          OK
        </button>
      </div>
    </div>
  );
}
