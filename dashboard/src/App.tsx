// Dashboard sztabu: mapa na żywo, panel „pilne”, „Wyślij pomoc” (W-37.1–W-37.3, W-38.1, W-38.3).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { trustedSet, type NodesFile } from '@iskra/core';
import nodes from '../../seed/nodes.json';
import { MapView } from './MapView.tsx';
import { hhmm, teams, urgentList, type UrgentItem } from './model.ts';
import { useNode } from './ws.ts';

export function App() {
  const { log, node, stats, online, error, assign } = useNode();
  const [selected, setSelected] = useState<string>();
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
  const items = useMemo(() => urgentList(log, trusted), [log, trusted]);
  const teamList = useMemo(() => teams(log), [log]);
  const points = useMemo(() => log.events.filter((e) => e.type === 'POINT'), [log]);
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
        {error && <span className="bad">błąd: {error}</span>}
      </header>
      <MapView items={items} points={points} selected={selected} onSelect={onSelect} now={now} />
      <aside className="side">
        <h2>Pilne ({items.length})</h2>
        {items.length === 0 && <p className="muted">Brak aktywnych zgłoszeń.</p>}
        <ol className="urgent">
          {items.map((it) => (
            <UrgentRow key={it.id} it={it} teams={teamList} selected={it.id === selected} onSelect={() => setSelected(it.id)} onAssign={(team) => assign(it.id, team, it.also)} />
          ))}
        </ol>
      </aside>
    </div>
  );
}

function UrgentRow({ it, teams, selected, onSelect, onAssign }: { it: UrgentItem; teams: { id8: string; name: string }[]; selected: boolean; onSelect: () => void; onAssign: (team: string) => void }) {
  const [team, setTeam] = useState(teams[0]?.id8 ?? '');
  useEffect(() => {
    if (!team && teams[0]) setTeam(teams[0].id8);
  }, [teams, team]);

  return (
    <li className={`item ${it.kind} ${selected ? 'sel' : ''} ${it.assigned ? 'assigned' : ''}`} onClick={onSelect}>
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
      </div>
    </li>
  );
}
