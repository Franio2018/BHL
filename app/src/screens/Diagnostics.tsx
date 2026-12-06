// Ekran diagnostyczny (W-25.2): otwiera się dotknięciem paska sieci. Odświeża się ze zdarzeń
// wtyczki; zgody i GPS co 5 s (nie mają zdarzeń).
import { useEffect, useState } from 'react';
import type { Nav } from '../App.tsx';
import { mesh } from '../api/index.ts';
import type { Fix, PermissionsState } from '../api/mesh.ts';
import { alarm } from '../alarm.ts';
import { diagnostics } from '../diagnostics.ts';
import { BEEP_PATTERN, torchPattern } from '../vigil.ts';
import { useMesh, useNow } from '../hooks.ts';

export function Diagnostics({ nav }: { nav: Nav }) {
  const { bag, status, snapshots, self } = useMesh();
  const now = useNow(5_000);
  const [extra, setExtra] = useState<{ permissions?: PermissionsState; fix?: Fix }>({});
  useEffect(() => {
    let alive = true;
    void Promise.all([mesh.permissions(), mesh.lastFix()]).then(([permissions, fix]) => alive && setExtra({ permissions, ...(fix ? { fix } : {}) }));
    return () => {
      alive = false;
    };
  }, [now]);

  return (
    <main className="screen diag">
      <h1>🔧 Diagnostyka</h1>
      {!status && <p className="muted">Czytam stan…</p>}
      {status &&
        diagnostics({ status, bag, snapshots: snapshots.length, now, ...extra, ...(self ? { publicKey: self } : {}) }).map((sec) => (
          <section key={sec.title} className="panel">
            <h2>{sec.title}</h2>
            <dl>
              {sec.rows.map((r) => (
                <div key={r.label} className="diag-row">
                  <dt>{r.label}</dt>
                  <dd className={r.warn ? 'warn' : undefined}>{r.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      <div className="spacer" />
      <button
        className="btn wide"
        onClick={() => {
          // Test czuwania po SOS (N-24): cicho i tylko 5 s, żeby nie budzić nikogo w nocy.
          void alarm.start({ torch: torchPattern(undefined), beep: BEEP_PATTERN, volume: 0.15 });
          setTimeout(() => void alarm.stop(), 5_000);
        }}
      >
        🔔 Test alarmu (cicho, 5 s)
      </button>
      <button className="btn wide" onClick={() => nav({ name: 'home' })}>
        ← Ekran główny
      </button>
    </main>
  );
}
