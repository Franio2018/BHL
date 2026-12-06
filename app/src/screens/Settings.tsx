// ⚙ Ustawienia: rola (W-03.1). Wybór przetrwa restart aplikacji. Układ z makiety 11: karta „Rola”
// z kafelkami, karta „Zgody” (tylko odczyt), identyfikator urządzenia na dole.
import { useEffect, useState } from 'react';
import type { Nav } from '../App.tsx';
import { mesh } from '../api/index.ts';
import type { PermissionKind, PermissionsState, Role } from '../api/mesh.ts';
import { Icon, type IconName, type Tone } from '../components/icons.tsx';
import { Page } from '../components/Page.tsx';
import { setVigilEnabled, vigilEnabled } from '../components/Vigil.tsx';
import { useMesh } from '../hooks.ts';
import { prefs } from '../prefs.ts';

export const ROLES: { role: Role; label: string; hint: string; icon: IconName }[] = [
  { role: 'resident', label: 'Mieszkaniec', hint: 'SOS, zgłoszenia, mapa', icon: 'house' },
  // skrzynka zamiast słuchawek z makiety (odstępstwo z INTERFEJS.md)
  { role: 'operator', label: 'Operator punktu', hint: 'zapasy i liczba osób w punkcie', icon: 'box' },
];

const PERMS: { kind: PermissionKind; label: string; icon: IconName; tone: Tone }[] = [
  { kind: 'nearby', label: 'Urządzenia w pobliżu', icon: 'bluetooth', tone: 'map' },
  { kind: 'location', label: 'Lokalizacja', icon: 'pin', tone: 'map' },
  { kind: 'notifications', label: 'Powiadomienia', icon: 'bell', tone: 'map' },
  { kind: 'battery', label: 'Bez optymalizacji baterii', icon: 'battery', tone: 'map' },
  { kind: 'sms', label: 'SMS (opcjonalnie)', icon: 'sms', tone: 'map' },
];
const PERM_TEXT = { granted: 'Włączone', denied: 'Wyłączone', prompt: 'Nie pytano' } as const;

export function currentRole(): Role {
  return (prefs.get('role') as Role | null) ?? 'resident';
}

export function Settings({ nav }: { nav: Nav }) {
  const [role, setRole] = useState<Role>(currentRole);
  const [perms, setPerms] = useState<PermissionsState>();
  const { self } = useMesh();
  const [vigil, setVigil] = useState(vigilEnabled);

  useEffect(() => {
    let alive = true;
    void mesh.permissions().then((p) => alive && setPerms(p));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <Page nav={nav} title="Ustawienia" battery>
      <section className="card" aria-labelledby="role-h">
        <h2 className="card-head" id="role-h">
          <Icon name="gear" size={30} tone="teal" />
          Rola
        </h2>
        <div className="roles" role="radiogroup" aria-labelledby="role-h">
          {ROLES.map((r) => (
            <button
              key={r.role}
              role="radio"
              aria-checked={role === r.role}
              className={`role ${role === r.role ? 'chosen' : ''}`}
              onClick={async () => {
                setRole(r.role);
                prefs.set('role', r.role);
                await mesh.setRole({ role: r.role });
                if (r.role === 'operator') nav({ name: 'operator' });
              }}
            >
              <Icon name={r.icon} size={36} />
              <strong>{r.label}</strong>
              <span className="sub">{r.hint}</span>
              <span className="radio" aria-hidden />
            </button>
          ))}
        </div>
      </section>
      <section className="card" aria-labelledby="vigil-h">
        <h2 className="card-head" id="vigil-h">
          <Icon name="clock" size={30} tone="report" />
          Czuwanie po SOS
        </h2>
        <button
          role="switch"
          aria-checked={vigil}
          className={`role vigil-switch ${vigil ? 'chosen' : ''}`}
          onClick={() => {
            setVigil(!vigil);
            setVigilEnabled(!vigil);
          }}
        >
          <strong>{vigil ? '✓ Włączone' : 'Wyłączone'}</strong>
          <span className="sub">Po twoim SOS telefon co 3 min pyta, czy jesteś przytomny. Bez odpowiedzi piszczy i świeci latarką.</span>
        </button>
      </section>
      {perms && (
        <section className="card rows" aria-labelledby="perm-h">
          <h2 className="card-head" id="perm-h">
            <Icon name="shield" size={32} tone="ok" />
            Zgody
          </h2>
          <ul className="list-rows">
            {PERMS.filter((p) => perms[p.kind] !== undefined).map((p) => {
              const v = perms[p.kind]!;
              return (
                <li key={p.kind} className="row-item">
                  <Icon name={p.icon} tone={p.tone} size={30} />
                  <span className="row-main">{p.label}</span>
                  <span className={`row-end ${v === 'granted' ? 'ok-text' : 'sub'}`}>{PERM_TEXT[v]}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <p className="sub center-text">Twój klucz: {self ? `${self.slice(0, 8)}…${self.slice(-4)}` : '…'} · utworzony automatycznie</p>
    </Page>
  );
}
