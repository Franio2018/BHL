// Łączność, ekran diagnostyczny (W-25.2, INTERFEJS.md, pkt 6, makieta 09): otwiera się dotknięciem
// paska sieci i zakładką „Łączność”. Na górze droga Ty → telefony obok → Sztab, potem liczniki i łącza.
// Odświeża się ze zdarzeń wtyczki; zgody i GPS co 5 s (nie mają zdarzeń).
import { useEffect, useState } from 'react';
import type { Nav } from '../App.tsx';
import { mesh } from '../api/index.ts';
import type { Fix, LinkName, LinkState, MeshStatus, PermissionsState } from '../api/mesh.ts';
import { Icon, LINK_ICON } from '../components/icons.tsx';
import { Page } from '../components/Page.tsx';
import { alarm } from '../alarm.ts';
import { diagnostics } from '../diagnostics.ts';
import { BEEP_PATTERN, torchPattern } from '../vigil.ts';
import { useMesh, useNow } from '../hooks.ts';
import { ago, hhmm, plural } from '../labels.ts';

const LINK_ORDER: LinkName[] = ['mesh', 'node', 'lora', 'sms', 'beacon'];
const LINK_SUB: Partial<Record<LinkName, string>> = { mesh: 'Bluetooth / Wi-Fi' };
/** Kolor kropki stanu łącza: działa zielona, czeka niebieska, błąd czerwona, wyłączone szara. */
const DOT: Record<LinkState, string> = { working: 'ok', idle: 'map', error: 'sos', off: 'wait' };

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

  const sections = status ? diagnostics({ status, bag, snapshots: snapshots.length, now, ...extra, ...(self ? { publicKey: self } : {}) }) : [];
  const links = sections.find((s) => s.title === 'Łącza');
  const counters = sections.find((s) => s.title === 'Liczniki');
  const rest = sections.filter((s) => s !== links && s !== counters);

  return (
    <Page nav={nav} title="Łączność" tab="net" className="diag">
      {!status && <p className="muted">Czytam stan…</p>}
      {status && (
        <>
          <Path status={status} now={now} />
          <div className="stats two">
            <Stat value={status.peersNearby} label="Telefony obok" tone="map" />
            <Stat value={status.carrying} label="Niosę zgłoszenia" tone="report" />
          </div>
          {links && (
            <section className="card rows" aria-label="Łącza">
              <h2 className="rows-title">Łącza</h2>
              <ul className="list-rows">
                {LINK_ORDER.map((name, i) => {
                  const row = links.rows[i]!;
                  const st = status.links.find((l) => l.name === name)?.state ?? 'off';
                  return (
                    <li key={name} className="row-item">
                      <Icon name={name === 'mesh' ? 'bluetooth' : name === 'node' ? 'server' : LINK_ICON[name].name} tone={name === 'node' ? 'wait' : LINK_ICON[name].tone} size={32} />
                      <span className="row-main">
                        {row.label.replace(/^\S+\s/, '')}
                        {LINK_SUB[name] && <span className="sub">{LINK_SUB[name]}</span>}
                      </span>
                      <span className={`row-end state-${DOT[st]}`}>
                        <span className="dot" aria-hidden />
                        {row.value}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {counters && (
            <div className="stats three">
              <Stat value={status.counters.received} label="Odebrane" tone="map" />
              <Stat value={status.counters.sent} label="Wysłane" tone="report" />
              <Stat value={status.counters.rejected} label="Odrzucone" tone={status.counters.rejected > 0 ? 'sos' : 'wait'} />
            </div>
          )}
          {rest.map((sec) => (
            <section key={sec.title} className="card rows" aria-label={sec.title}>
              <h2 className="rows-title">{sec.title}</h2>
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
        </>
      )}
    </Page>
  );
}

function Stat({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <div className={`stat stat-${tone}`}>
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

/**
 * Droga zgłoszeń (makieta 09, z poprawką z INTERFEJS.md: Ty → Urządzenie → Sztab). Ile telefonów
 * jest obok, wiemy tylko jako liczbę: rysujemy do dwóch, resztę jako „+N”. Gdy węzeł jest osiągalny
 * wprost, zielona linia idzie z „Ty” prosto do Sztabu.
 */
function Path({ status, now }: { status: MeshStatus; now: number }) {
  const peers = status.peersNearby;
  const direct = status.node.reachable;
  const viaPhones = !direct && peers > 0 && status.node.lastAckAt !== undefined;
  const hq = direct ? 'Połączono' : status.node.lastAckAt !== undefined ? `${hhmm(status.node.lastAckAt)} · ${ago(now - status.node.lastAckAt)}` : 'Brak kontaktu';
  const devices = Math.min(peers, 2);
  return (
    <div className="path" role="img" aria-label={`Ty, ${peers ? `${peers} ${plural(peers, 'telefon', 'telefony', 'telefonów')} obok` : 'nikogo obok'}, sztab: ${hq}`}>
      <svg className="path-lines" viewBox="0 0 340 262" preserveAspectRatio="none" aria-hidden>
        {devices >= 1 && <path d="M134 56 C 100 64, 84 76, 82 96" className="line-peer" />}
        {devices >= 2 && <path d="M206 56 C 240 64, 256 76, 258 96" className={viaPhones ? 'line-ok' : 'line-peer'} />}
        {devices === 1 && viaPhones && <path d="M82 186 C 82 214, 90 230, 99 230" className="line-ok" />}
        {devices >= 2 && viaPhones && <path d="M258 186 C 258 214, 250 230, 241 230" className="line-ok" />}
        {direct && <path d="M170 86 L 170 202" className="line-ok" />}
      </svg>
      <div className="path-me">
        <Icon name="person" size={34} />
        <span>Ty</span>
      </div>
      {devices === 0 && (
        <div className="path-dev off" style={{ left: '4%' }}>
          <Icon name="mobile" size={26} />
          <strong>Nikogo obok</strong>
        </div>
      )}
      {Array.from({ length: devices }, (_, i) => (
        <div key={i} className="path-dev" style={i === 0 ? { left: '4%' } : { right: '4%' }}>
          <Icon name="mobile" size={26} />
          <strong>
            Urządzenie {i + 1}
            {i === 1 && peers > 2 ? ` +${peers - 2}` : ''}
          </strong>
          <span className="state-ok">
            <span className="dot" aria-hidden /> Online
          </span>
        </div>
      ))}
      <div className={`path-hq ${direct || viaPhones ? 'on' : ''}`}>
        <Icon name="building" size={40} />
        <span>
          <strong>Sztab</strong>
          <span className={direct || viaPhones ? 'state-ok' : 'state-wait'}>
            <span className="dot" aria-hidden /> {hq}
          </span>
        </span>
      </div>
    </div>
  );
}
