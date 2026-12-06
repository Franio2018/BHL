// Widok operatora punktu (W-32.1, INTERFEJS.md, pkt 7): wybór punktu, zapasy −10 / −1 / +1 / +10,
// liczba osób → `STOCK_DELTA`, status otwarty / pełny / zamknięty → `POINT_STATUS` (W-32.2). Zmiana w ≤ 3 dotknięciach. Kolejne dotknięcia tego samego zasobu
// w ciągu 1,5 s idą jako jedno zdarzenie (mniej zdarzeń w sieci, limit 60 / h na autora).
import { useEffect, useRef, useState } from 'react';
import { fromHex, POINT_STATUSES, type PointStatus, type Resource } from '@iskra/core';
import type { Nav } from '../App.tsx';
import { mesh } from '../api/index.ts';
import { Icon, POINT_ICON } from '../components/icons.tsx';
import { Page } from '../components/Page.tsx';
import { PointCard } from '../components/PointCard.tsx';
import { POINT_STATUS_LABEL } from '../components/PointCard.tsx';
import { useMesh, useNow, usePoints } from '../hooks.ts';
import { RESOURCE } from '../labels.ts';
import { prefs } from '../prefs.ts';

export const BATCH_MS = 1_500;
const ROWS: Resource[] = ['water', 'food', 'fuel', 'meds', 'people'];
const STEPS = [-10, -1, 1, 10];

export function Operator({ nav }: { nav: Nav }) {
  const { bag, snapshots } = useMesh();
  const pts = usePoints(bag, snapshots);
  const now = useNow(60_000);
  const [pointId, setPointId] = useState<string | null>(() => prefs.get('operatorPoint'));
  const [pending, setPending] = useState<Partial<Record<Resource, number>>>({});
  const [saving, setSaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pendingRef = useRef(pending);
  pendingRef.current = pending;

  const flush = async () => {
    const id = pointId;
    const todo = Object.entries(pendingRef.current).filter(([, d]) => d) as [Resource, number][];
    if (!id || !todo.length) return;
    setSaving(true);
    try {
      for (const [resource, delta] of todo) await mesh.publish({ type: 'STOCK_DELTA', data: { ref: fromHex(id), resource, delta } });
      setPending({});
    } finally {
      setSaving(false);
    }
  };

  // zapisz przed wyjściem z ekranu
  useEffect(() => () => {
    clearTimeout(timer.current);
    void flush();
  }, [pointId]);

  const p = pts.find((x) => x.id === pointId);

  if (!p) {
    return (
      <Page nav={nav} title="Wybierz swój punkt">
        {pts.length === 0 && <p className="muted">Brak punktów w danych startowych.</p>}
        <ul className="list">
          {pts.map((x) => (
            <li key={x.id}>
              <button
                className="card card-btn"
                onClick={() => {
                  prefs.set('operatorPoint', x.id);
                  setPointId(x.id);
                }}
              >
                <span className="with-icon">
                  <Icon name={POINT_ICON[x.kind].name} tone={POINT_ICON[x.kind].tone} size={32} />
                  <strong>{x.name}</strong>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Page>
    );
  }

  const tap = (r: Resource, d: number) => {
    setPending((x) => ({ ...x, [r]: (x[r] ?? 0) + d }));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), BATCH_MS);
  };

  const value = (r: Resource) => (r === 'people' ? p.people : p.stock[r]);

  const leave = async () => {
    clearTimeout(timer.current);
    await flush();
    nav({ name: 'home' });
  };

  return (
    <Page nav={nav} title="Mój punkt" onBack={() => void leave()}>
      <PointCard p={p} now={now} />
      <div className="choice-row" role="group" aria-label="Status punktu">
        {POINT_STATUSES.map((s: PointStatus) => (
          <button
            key={s}
            className={`btn tall ${p.status === s ? 'primary' : 'outline-soft'}`}
            aria-pressed={p.status === s}
            disabled={saving}
            onClick={() => p.status !== s && void mesh.publish({ type: 'POINT_STATUS', data: { ref: fromHex(p.id), status: s } })} // W-32.2
          >
            {POINT_STATUS_LABEL[s]}
          </button>
        ))}
      </div>
      <ul className="list">
        {ROWS.map((r) => {
          const d = pending[r] ?? 0;
          return (
            <li key={r} className="card stock-row">
              <div className="row">
                <strong>{RESOURCE[r].label}</strong>
                <span className="count">
                  {Math.max(0, value(r) + d)} <small>{RESOURCE[r].unit}</small>
                </span>
              </div>
              <div className="steps">
                {STEPS.map((s) => (
                  <button key={s} className="btn outline-soft" onClick={() => tap(r, s)} aria-label={`${RESOURCE[r].label} ${s > 0 ? '+' : ''}${s}`}>
                    {s > 0 ? `+${s}` : `−${-s}`}
                  </button>
                ))}
              </div>
              {d !== 0 && <div className="muted">{saving ? 'zapisuję…' : `zmiana ${d > 0 ? '+' : ''}${d}, zapis za chwilę`}</div>}
            </li>
          );
        })}
      </ul>
      <button
        className="btn outline wide"
        onClick={async () => {
          clearTimeout(timer.current);
          await flush();
          prefs.set('operatorPoint', '');
          setPointId(null);
        }}
      >
        Zmień punkt
      </button>
      <button className="btn outline wide" onClick={() => void leave()}>
        <Icon name="home" size={26} />
        Ekran główny
      </button>
    </Page>
  );
}
