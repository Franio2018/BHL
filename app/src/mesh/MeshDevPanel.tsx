// Ekran diagnostyczny mesh (A2): do testu radia na S24 + A3 (W-K11, app/TEST_RADIA.md).
// Nie jest ekranem dla mieszkańca; ekrany robi A3 (app/src/).
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { decodeSnapshot, hazardData, sosData, type SignedSnapshot } from '@iskra/core';
import { getMesh, type BagItem, type Mesh, type MeshStatus } from './index.ts';

const LABEL: Record<string, string> = {
  SOS: '🆘 SOS',
  HAZARD: '⚠️ Zgłoszenie',
  SURVEY: 'Ankieta',
  NODE_ACK: '✓ Potwierdzenie sztabu',
  ASSIGN: '🚑 Ekipa w drodze',
  LOCATION_UPDATE: 'Pozycja',
};

const btn: CSSProperties = {
  minHeight: 56,
  fontSize: 18,
  fontWeight: 600,
  borderRadius: 10,
  border: '2px solid #888',
  background: '#1a1a1a',
  color: '#fff',
  padding: '8px 14px',
  flex: '1 1 140px',
};
const row: CSSProperties = { display: 'flex', gap: 8, flexWrap: 'wrap', margin: '8px 0' };
const box: CSSProperties = { border: '1px solid #444', borderRadius: 10, padding: 12, margin: '10px 0' };

function ago(ms?: number): string {
  if (!ms) return 'nigdy';
  const s = Math.round((Date.now() - ms) / 1000);
  return s < 60 ? `${s} s temu` : `${Math.round(s / 60)} min temu`;
}

export function MeshDevPanel() {
  const [mesh, setMesh] = useState<Mesh>();
  const [status, setStatus] = useState<MeshStatus>();
  const [bag, setBag] = useState<BagItem[]>([]);
  const [snaps, setSnaps] = useState<SignedSnapshot[]>([]);
  const [logs, setLogs] = useState<string[]>([]);
  const [pending, setPending] = useState<BagItem>();
  const [url, setUrl] = useState('');
  const [, force] = useState(0);
  const logRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    let off: (() => void)[] = [];
    void getMesh().then(async (m) => {
      setMesh(m);
      setUrl(m.getNodeUrl());
      const refresh = async () => {
        setBag(await m.list());
        setSnaps((await m.bag.snapshots()).map((raw) => decodeSnapshot(raw)).sort((a, b) => b.gen - a.gen));
      };
      off.push(m.onChange(() => void refresh()), m.onStatus(setStatus));
      await refresh();
      setStatus(m.status());
      const perms = await m.checkPermissions().catch(() => undefined);
      if (perms && !perms.granted) await m.requestPermissions();
      await m.start({ keepAwake: true });
    });
    const t = setInterval(() => {
      force((x) => x + 1);
      void getMesh().then((m) => setLogs([...m.logs]));
    }, 1000);
    return () => {
      clearInterval(t);
      off.forEach((f) => f());
    };
  }, []);

  useEffect(() => {
    logRef.current?.scrollTo(0, logRef.current.scrollHeight);
  }, [logs]);

  if (!mesh || !status) return <p style={{ padding: 16 }}>Otwieram torbę…</p>;

  const publish = async (kind: 'SOS' | 'HAZARD') => {
    const item =
      kind === 'SOS'
        ? await mesh.publish('SOS', sosData({ ch: 'mesh' }))
        : await mesh.publish('HAZARD', hazardData({ category: 'accident' }));
    setPending(item);
  };
  const left = pending?.holdUntil ? Math.ceil((pending.holdUntil - Date.now()) / 1000) : 0;
  const n = status.node;

  return (
    <div style={{ padding: 16, maxWidth: 720, margin: '0 auto' }}>
      <h1 style={{ fontSize: 22, margin: '4px 0' }}>ISKRA · diagnostyka mesh</h1>
      <div style={{ color: '#aaa' }}>
        Ja: {mesh.name} · klucz {status.self.slice(0, 8)}…
      </div>

      <div style={box}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>
          {status.neighbors.length} {status.neighbors.length === 1 ? 'telefon' : 'telefony'} obok · niosę {status.carrying}
          {status.carryingSos ? ` (${status.carryingSos} SOS)` : ''}
        </div>
        <div>
          Ogłaszanie: {status.advertising ? 'tak' : 'NIE'} · szukanie: {status.discovering ? 'tak' : 'NIE'} · widzę: {status.found}
        </div>
        {status.permissions && !status.permissions.granted && (
          <div style={{ color: '#ff6b6b' }}>Brak zgód: {status.permissions.missing.join(', ')}</div>
        )}
        {status.neighbors.map((nb) => (
          <div key={nb.endpointId}>
            📶 {nb.name} (od {ago(nb.since)})
          </div>
        ))}
        <div style={{ marginTop: 6 }}>
          Sztab ({n.url}): {n.lastOkAt ? `✓ ${ago(n.lastOkAt)}` : 'brak kontaktu'}
          {n.lastError ? ` · ${n.lastError}` : ''}
          {n.lastReport ? ` · wysłano ${n.lastReport.sent}, potwierdzeń ${n.lastReport.acks}` : ''}
        </div>
        <div>
          Migawka:{' '}
          {snaps.length
            ? snaps.map((s) => (
                <span key={s.node}>
                  węzeł {s.node.slice(0, 8)}…, z {new Date(s.gen).toLocaleTimeString('pl-PL')}, punktów {s.points.length},
                  incydentów {s.incidents.length}{' '}
                </span>
              ))
            : 'brak'}
        </div>
      </div>

      <div style={row}>
        <button style={{ ...btn, borderColor: '#ff3b30' }} onClick={() => void publish('SOS')}>
          Testowe SOS
        </button>
        <button style={btn} onClick={() => void publish('HAZARD')}>
          Testowe zgłoszenie
        </button>
      </div>
      {pending && left > 0 && (
        <div style={row}>
          <button
            style={{ ...btn, borderColor: '#ffcc00' }}
            onClick={async () => {
              await mesh.undo(pending.id);
              setPending(undefined);
            }}
          >
            Cofnij ({left})
          </button>
        </div>
      )}

      <div style={row}>
        <button style={btn} onClick={() => void mesh.syncNow().catch(() => undefined)}>
          Wyślij do sztabu teraz
        </button>
        <button style={btn} onClick={() => void mesh.requestPermissions()}>
          Zgody
        </button>
      </div>
      <div style={row}>
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          style={{ ...btn, fontWeight: 400, flex: '3 1 220px', textAlign: 'left' }}
          aria-label="Adres węzła"
        />
        <button style={btn} onClick={() => mesh.setNodeUrl(url)}>
          Zapisz adres
        </button>
      </div>

      <h2 style={{ fontSize: 18 }}>Torba ({bag.length})</h2>
      {bag.map((e) => (
        <div key={e.id} style={{ ...box, margin: '6px 0', padding: 8 }}>
          <b>{LABEL[e.type] ?? e.type}</b> · {e.id8}
          <div style={{ color: '#ccc' }}>
            {e.own ? 'moje' : e.hops > 0 ? `📡 z sieci telefonów, ${e.hops} przeskok(i)` : `od: ${e.via}`}
            {e.holdUntil && e.holdUntil > Date.now() ? ' · czeka (Cofnij)' : ''}
            {e.deliveredAt ? ' · ✓ dotarło do sztabu' : ''}
            {' · '}
            {new Date(e.ts).toLocaleTimeString('pl-PL')}
          </div>
        </div>
      ))}

      <h2 style={{ fontSize: 18 }}>Log</h2>
      <pre ref={logRef} style={{ ...box, maxHeight: 260, overflow: 'auto', fontSize: 13, whiteSpace: 'pre-wrap' }}>
        {logs.join('\n')}
      </pre>
    </div>
  );
}
