// Dashboard sztabu: mapa na żywo, panel „pilne”, „Wyślij pomoc” (W-37.1–W-37.3, W-38.1, W-38.3).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { trustedSet, type NodesFile } from '@iskra/core';
import nodes from '../../seed/nodes.json';
import seedFile from '../../seed/seed-events.json';
import { MapView } from './MapView.tsx';
import { SimChart } from './SimChart.tsx';
import { closeRefs, forecastText, gatewayStatus, generatorText, hhmm, pointList, stockLine, teams, urgentList, type UrgentItem } from './model.ts';
import { useNode } from './ws.ts';

const seedAuthors: ReadonlySet<string> = new Set([String((seedFile as { author: string }).author).toLowerCase()]);
const STATUS = { open: 'otwarty', full: 'pełny', closed: 'zamknięty' } as const;

export function App() {
  const { log, node, stats, online, error, assign, close } = useNode();
  const [selected, setSelected] = useState<string>();
  const [showSim, setShowSim] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(t);
  }, []);

  // Zaufane: lista z seed/nodes.json i węzeł, z którym rozmawiamy (jego ASSIGN i CLOSE).
  const trusted = useMemo(() => {
    const s = trustedSet(nodes as NodesFile);
    if (node) s.add(node);
    return s;
  }, [node]);
  const items = useMemo(() => urgentList(log, trusted, now), [log, trusted, now]);
  const teamList = useMemo(() => teams(log), [log]);
  const points = useMemo(() => pointList(log, seedAuthors), [log]);
  const gateways = useMemo(() => gatewayStatus(log, now), [log, now]);
  const onSelect = useCallback((id: string) => setSelected(id), []);

  return (
    <div className="layout">
      <header className="top">
        <strong>ISKRA · sztab</strong>
        <span className={online ? 'ok' : 'bad'}>{online ? '● węzeł połączony' : '● brak połączenia z węzłem'}</span>
        <span>zdarzeń w dzienniku: {stats?.events ?? '…'}</span>
        <span className={stats?.rejected ? 'warn' : ''} title={stats ? Object.entries(stats.rejectsByReason).map(([k, v]) => `${k}: ${v}`).join(', ') : ''}>
          odrzucone fałszywki: {stats?.rejected ?? 0}
        </span>
        {gateways.map((g) => (
          <span key={g}>{g}</span>
        ))}
        {error && <span className="bad">błąd: {error}</span>}
        <button className="btn sim-btn" aria-pressed={showSim} onClick={() => setShowSim((v) => !v)}>
          📈 Symulator
        </button>
      </header>
      <div className="map-cell">
        <MapView items={items} points={points} selected={selected} onSelect={onSelect} now={now} />
        {showSim && <SimChart onClose={() => setShowSim(false)} />}
      </div>
      <aside className="side">
        <h2>Pilne ({items.length})</h2>
        {items.length === 0 && <p className="muted">Brak aktywnych zgłoszeń.</p>}
        <ol className="urgent">
          {items.map((it) => (
            <UrgentRow key={it.id} it={it} teams={teamList} selected={it.id === selected} onSelect={() => setSelected(it.id)} onAssign={(team) => assign(it.id, team, it.also)} onClose={() => close(closeRefs(it))} />
          ))}
        </ol>
        <h2>Punkty od najbardziej zagrożonych ({points.length})</h2>
        <ol className="points">
          {points.map((p, n) => (
            <li key={p.id} className={`item point ${p.forecast ? `fc-border-${p.forecast.color}` : ''}`}>
              <div className="item-head">
                <strong>
                  <span className="rank">{n + 1}.</span> {p.name}
                </strong>
                <span className={`status-${p.status}`}>{STATUS[p.status]}</span>
              </div>
              {forecastText(p) && <div className={`forecast fc-${p.forecast!.color}`}>{forecastText(p)}</div>}
              {generatorText(p) && <div className="details">{generatorText(p)}</div>}
              <div className="details">{stockLine(p)}</div>
              {(p.capacity > 0 || p.people > 0) && (
                <div className="details">
                  osoby: {p.people}
                  {p.capacity > 0 ? ` / ${p.capacity}` : ''}
                </div>
              )}
              <div className="details">zmiana: {hhmm(p.updatedAt)}</div>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}

function UrgentRow({
  it, teams, selected, onSelect, onAssign, onClose,
}: { it: UrgentItem; teams: { id8: string; name: string }[]; selected: boolean; onSelect: () => void; onAssign: (team: string) => void; onClose: () => void }) {
  const [team, setTeam] = useState(teams[0]?.id8 ?? '');
  const [confirm, setConfirm] = useState(false);
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!team && teams[0]) setTeam(teams[0].id8);
  }, [teams, team]);
  // Kliknięcie na mapie: pozycja ma być widoczna w panelu (bez animacji, INTERFEJS.md).
  useEffect(() => {
    if (selected) row.current?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  return (
    <li ref={row} className={`item ${it.kind} ${selected ? 'sel' : ''} ${it.assigned ? 'assigned' : ''}`} onClick={onSelect}>
      <div className="item-head">
        <strong>{it.title}</strong>
        <span className="muted">{hhmm(it.ts)}</span>
      </div>
      <div className="details">{it.details.join(' · ')}</div>
      {it.assigned && (
        <div className="team-tag">
          🚑 {it.assigned.teamName} · {hhmm(it.assigned.at)}
        </div>
      )}
      <div className="assign" onClick={(e) => e.stopPropagation()}>
        <select value={team} onChange={(e) => setTeam(e.target.value)} aria-label="Ekipa">
          {teams.map((t) => (
            <option key={t.id8} value={t.id8}>
              {t.name}
            </option>
          ))}
        </select>
        <button className="btn send" disabled={!team} onClick={() => onAssign(team)}>
          {it.assigned ? 'Zmień ekipę' : 'Wyślij pomoc'}
        </button>
        {!confirm && (
          <button className="btn close" onClick={() => setConfirm(true)}>
            Zamknij
          </button>
        )}
      </div>
      {confirm && (
        <div className="confirm" onClick={(e) => e.stopPropagation()}>
          <span>Na pewno? {it.kind === 'sos' ? 'SOS' : 'Incydent'} zniknie z pilnych na wszystkich telefonach.</span>
          <button
            className="btn close-yes"
            onClick={() => {
              setConfirm(false);
              onClose();
            }}
          >
            Tak, zamknij
          </button>
          <button className="btn close" onClick={() => setConfirm(false)}>
            Nie
          </button>
        </div>
      )}
    </li>
  );
}
