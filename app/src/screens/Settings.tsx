// ⚙ Ustawienia: rola (W-03.1). Wybór przetrwa restart aplikacji.
import { useState } from 'react';
import type { Nav } from '../App.tsx';
import { mesh } from '../api/index.ts';
import type { Role } from '../api/mesh.ts';
import { useMesh } from '../hooks.ts';
import { prefs } from '../prefs.ts';

export const ROLES: { role: Role; label: string; hint: string }[] = [
  { role: 'resident', label: '🏠 Mieszkaniec', hint: 'SOS, zgłoszenia, mapa' },
  { role: 'operator', label: '📦 Operator punktu', hint: 'zapasy i liczba osób w punkcie' },
];

export function currentRole(): Role {
  return (prefs.get('role') as Role | null) ?? 'resident';
}

export function Settings({ nav }: { nav: Nav }) {
  const [role, setRole] = useState<Role>(currentRole);
  const { self } = useMesh();

  return (
    <main className="screen">
      <h1>⚙ Ustawienia</h1>
      <h2>Rola</h2>
      <div className="list" role="radiogroup">
        {ROLES.map((r) => (
          <button
            key={r.role}
            role="radio"
            aria-checked={role === r.role}
            className={`card card-btn ${role === r.role ? 'chosen' : ''}`}
            onClick={async () => {
              setRole(r.role);
              prefs.set('role', r.role);
              await mesh.setRole({ role: r.role });
              if (r.role === 'operator') nav({ name: 'operator' });
            }}
          >
            <strong>{r.label}</strong>
            <span className="muted">{r.hint}</span>
          </button>
        ))}
      </div>
      <p className="muted">Twój klucz: {self ? `${self.slice(0, 8)}…${self.slice(-4)}` : '…'}</p>
      <div className="spacer" />
      <button className="btn wide" onClick={() => nav({ name: 'home' })}>
        ← Ekran główny
      </button>
    </main>
  );
}
