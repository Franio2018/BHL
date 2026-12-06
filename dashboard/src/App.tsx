// Dashboard sztabu: mapa na żywo, panel „pilne”, „Wyślij pomoc” (W-37.1–W-37.3, W-38.1, W-38.3),
// ekipy z dyspozycyjnością, punkty z zasobami i podgląd dziennika z odrzuconymi fałszywkami.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { trustedSet, type NodesFile } from '@iskra/core';
import nodes from '../../seed/nodes.json';
import seedFile from '../../seed/seed-events.json';
import { MapView } from './MapView.tsx';
import { SimChart } from './SimChart.tsx';
import {
  closeRefs, forecastText, gatewayStatus, generatorText, hhmm, logRows, placesText, POINT_KIND, pointList, stockLine, teamBoard, teamGroups, teams, urgentList,
  type Log, type RejectJson, type TeamRow, type UrgentItem,
} from './model.ts';
import { fetchRejects, useNode, type Stats } from './ws.ts';

const seedAuthors: ReadonlySet<string> = new Set([String((seedFile as { author: string }).author).toLowerCase()]);
const STATUS = { open: 'otwarty', full: 'pełny', closed: 'zamknięty' } as const;
type Tab = 'urgent' | 'teams' | 'points' | 'log';

/** „12 min”, „4 h”, „1 h 05 min”. */
function durText(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60_000));
  if (min < 60) return `${min} min`;
  const m = min % 60;
  return m ? `${Math.floor(min / 60)} h ${String(m).padStart(2, '0')} min` : `${min / 60} h`;
}

export function App() {
  const { log, node, stats, online, error, assign, close } = useNode();
  const [selected, setSelected] = useState<string>();
  const [showSim, setShowSim] = useState(false);
  const [tab, setTab] = useState<Tab>('urgent');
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
  const board = useMemo(() => teamBoard(teamList, items), [teamList, items]);
  const freeTeams = board.filter((t) => t.tasks.length === 0).length;
  const openTask = useCallback((id: string) => {
    setSelected(id);
    setTab('urgent');
  }, []);
  const pointIds = useMemo(() => new Set(points.map((p) => p.id)), [points]);
  // Kliknięcie na mapie otwiera zakładkę z tym obiektem.
  const onSelect = useCallback(
    (id: string) => {
      setSelected(id);
      setTab(pointIds.has(id) ? 'points' : 'urgent');
    },
    [pointIds],
  );
  // Jak w „Pilne”: zaznaczony punkt ma być widoczny w panelu (bez animacji, INTERFEJS.md).
  const pointsList = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (tab === 'points') pointsList.current?.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  }, [selected, tab]);

  return (
    <div className="layout">
      <header className="top">
        <strong>ISKRA · sztab</strong>
        <span className={online ? 'ok' : 'bad'}>{online ? '● węzeł połączony' : '● brak połączenia z węzłem'}</span>
        <button className="link" onClick={() => setTab('log')}>
          zdarzeń w dzienniku: {stats?.events ?? '…'}
        </button>
        <button className={`link ${stats?.rejected ? 'warn' : ''}`} onClick={() => setTab('log')}>
          odrzucone fałszywki: {stats?.rejected ?? 0}
        </button>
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
        <nav className="tabs" role="tablist">
          <TabButton tab="urgent" cur={tab} set={setTab}>
            Pilne ({items.length})
          </TabButton>
          <TabButton tab="teams" cur={tab} set={setTab}>
            Ekipy ({freeTeams}/{board.length} wolne)
          </TabButton>
          <TabButton tab="points" cur={tab} set={setTab}>
            Punkty ({points.length})
          </TabButton>
          <TabButton tab="log" cur={tab} set={setTab}>
            Dziennik
          </TabButton>
        </nav>
        {tab === 'urgent' && (
          <>
            {items.length === 0 && <p className="muted">Brak aktywnych zgłoszeń.</p>}
            <ol className="urgent">
              {items.map((it) => (
                <UrgentRow key={it.id} it={it} teams={teamList} selected={it.id === selected} onSelect={() => setSelected(it.id)} onAssign={(team) => assign(it.id, team, it.also)} onClose={() => close(closeRefs(it))} />
              ))}
            </ol>
          </>
        )}
        {tab === 'teams' && (
          <>
            {board.length === 0 && <p className="muted">Brak ekip w danych startowych.</p>}
            {teamGroups(board).map((g) => (
              <details key={g.key} className="group">
                <summary>
                  <span>
                    {g.icon} {g.label}
                  </span>
                  <span className={g.free ? 'ok' : 'warn'}>
                    {g.free}/{g.total} wolne
                  </span>
                </summary>
                {g.subgroups.map((sg) =>
                  sg.label && g.subgroups.length > 1 ? (
                    <details key={sg.key} className="group sub">
                      <summary>
                        <span>{sg.label}</span>
                        <span className={sg.free ? 'ok' : 'warn'}>
                          {sg.free}/{sg.rows.length} wolne
                        </span>
                      </summary>
                      <TeamList rows={sg.rows} icon={g.icon} now={now} onTask={openTask} />
                    </details>
                  ) : (
                    <TeamList key={sg.key} rows={sg.rows} icon={g.icon} now={now} onTask={openTask} />
                  ),
                )}
              </details>
            ))}
          </>
        )}
        {tab === 'points' && (
          <>
            <PointTotals points={points} />
            <ol className="points" ref={pointsList}>
              {points.map((p, n) => (
                <li
                  key={p.id}
                  className={`item point ${p.forecast ? `fc-border-${p.forecast.color}` : ''} ${p.id === selected ? 'sel' : ''}`}
                  onClick={() => setSelected(p.id)}
                >
                  <div className="item-head">
                    <strong>
                      <span className="rank">{n + 1}.</span> {POINT_KIND[p.kind].icon} {p.name}
                    </strong>
                    <span className={`status-${p.status}`}>{STATUS[p.status]}</span>
                  </div>
                  {forecastText(p) && <div className={`forecast fc-${p.forecast!.color}`}>{forecastText(p)}</div>}
                  {generatorText(p) && <div className="details">{generatorText(p)}</div>}
                  <div className="details">📦 {stockLine(p)}</div>
                  {(p.capacity > 0 || p.people > 0) && (
                    <div className="details">
                      👥 osoby: {p.people}
                      {p.capacity > 0 ? ` / ${p.capacity}` : ''}
                      {placesText(p) ? ` · ${placesText(p)}` : ''}
                    </div>
                  )}
                  <div className="details">zmiana: {hhmm(p.updatedAt)}</div>
                </li>
              ))}
            </ol>
          </>
        )}
        {tab === 'log' && <LogPanel log={log} node={node} stats={stats} />}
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

function TeamList({ rows, icon, now, onTask }: { rows: TeamRow[]; icon: string; now: number; onTask: (id: string) => void }) {
  return (
    <ol className="urgent">
      {rows.map((t) => (
        <li key={t.id8} className={`item team ${t.tasks.length ? 'busy' : 'free'}`}>
          <div className="item-head">
            <strong>
              {icon} {t.name}
            </strong>
            <span className={t.tasks.length ? 'warn' : 'ok'}>{t.tasks.length ? 'zajęta' : 'wolna'}</span>
          </div>
          {t.tasks.map((k) => (
            <button key={k.id} className="task" onClick={() => onTask(k.id)}>
              {k.title} · od {hhmm(k.at)} ({durText(now - k.at)})
            </button>
          ))}
        </li>
      ))}
    </ol>
  );
}

function TabButton({ tab, cur, set, children }: { tab: Tab; cur: Tab; set: (t: Tab) => void; children: React.ReactNode }) {
  return (
    <button role="tab" aria-selected={tab === cur} className={`tab ${tab === cur ? 'on' : ''}`} onClick={() => set(tab)}>
      {children}
    </button>
  );
}

/** Suma po otwartych punktach: ludzie i miejsca, zapasy. */
function PointTotals({ points }: { points: ReturnType<typeof pointList> }) {
  const open = points.filter((p) => p.status !== 'closed');
  const people = open.reduce((a, p) => a + p.people, 0);
  const cap = open.reduce((a, p) => a + p.capacity, 0);
  const sum = (k: 'water' | 'food' | 'fuel' | 'meds') => open.reduce((a, p) => a + p.stock[k], 0);
  return (
    <div className="totals">
      <div>
        👥 w punktach: <strong>{people}</strong> osób{cap > 0 ? `, wolnych miejsc: ${Math.max(0, cap - people)} z ${cap}` : ''}
      </div>
      <div>
        📦 razem: woda {sum('water')} l · żywność {sum('food')} racji · paliwo {sum('fuel')} l · leki {sum('meds')} op.
      </div>
    </div>
  );
}

/** Dziennik węzła (z pamięci dashboardu) i rejestr odrzuconych fałszywek (z węzła, na żądanie). */
function LogPanel({ log, node, stats }: { log: Log; node?: string; stats?: Stats }) {
  const rows = useMemo(() => logRows(log, { node, seed: seedAuthors }), [log, node]);
  const [rejects, setRejects] = useState<RejectJson[]>();
  const [err, setErr] = useState<string>();
  // pobierz przy otwarciu zakładki i po każdej nowej fałszywce
  useEffect(() => {
    fetchRejects()
      .then((r) => {
        setRejects(r);
        setErr(undefined);
      })
      .catch((e: unknown) => setErr(String(e)));
  }, [stats?.rejected]);

  return (
    <>
      <h2>Odrzucone fałszywki ({stats?.rejected ?? 0})</h2>
      {err && <p className="bad">Nie udało się pobrać rejestru: {err}</p>}
      {rejects && rejects.length === 0 && <p className="muted">Węzeł niczego nie odrzucił.</p>}
      <ol className="log">
        {rejects?.map((r, n) => (
          <li key={n} className="log-row reject">
            <span className="muted">{hhmm(r.at)}</span> <strong>⛔ {r.label}</strong>
            {r.detail ? <span className="muted"> · {r.detail}</span> : null}
            <span className="muted"> · {r.size} B</span>
          </li>
        ))}
      </ol>
      <h2>
        Dziennik ({log.events.length}
        {rows.length < log.events.length ? `, najnowsze ${rows.length}` : ''})
      </h2>
      <ol className="log">
        {rows.map((r) => (
          <li key={r.id} className={`log-row t-${r.type}`}>
            <span className="muted">{hhmm(r.at)}</span> <strong>{r.label}</strong>
            {r.summary ? <span> · {r.summary}</span> : null}
            <div className="muted small">
              autor {r.author}… · {r.channel}
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
