// SOS po przytrzymaniu: „Cofnij (5)”, potem ekran czekania (W-05.2, W-05.6, INTERFEJS.md, pkt 3).
import type { Nav } from '../App.tsx';
import { UndoButton } from '../components/UndoButton.tsx';
import { useMesh, useNow } from '../hooks.ts';
import { plural } from '../labels.ts';

export function Sos({ id, nav }: { id: string; nav: Nav }) {
  const { bag, status } = useMesh();
  const now = useNow(500);
  const item = bag.find((b) => b.event.id === id);
  const holding = item?.holdUntil !== undefined && item.holdUntil > now;
  const peers = status?.peersNearby ?? 0;

  if (!item) {
    // jeszcze się nie wczytało albo cofnięte
    return <main className="screen sos-screen" />;
  }

  return (
    <main className="screen sos-screen">
      <h1>🆘 {holding ? 'SOS ZAPISANE' : 'TWOJE SOS JEST NADAWANE'}</h1>
      {holding ? (
        <p className="lead">Nic nie wyszło jeszcze z telefonu. Jeśli to pomyłka, cofnij.</p>
      ) : (
        <section className="panel">
          <p className="lead">{peers === 0 ? 'Szukam telefonów obok…' : 'Przekazuję telefonom obok.'}</p>
          <p className="row">
            <span>📡 Telefony obok</span>
            <strong className="count">{peers}</strong>
          </p>
          {peers > 0 && <p className="muted">{`${peers} ${plural(peers, 'telefon', 'telefony', 'telefonów')} w zasięgu`}</p>}
        </section>
      )}
      <UndoButton id={id} holdUntil={item.holdUntil} onUndone={() => nav({ name: 'home', notice: 'SOS cofnięte. Nic nie zostało wysłane.' })} />
      <div className="spacer" />
      <a className="btn call wide" href="tel:112">
        📞 Zadzwoń 112
      </a>
      <button className="btn wide" onClick={() => nav({ name: 'home' })}>
        ← Ekran główny
      </button>
    </main>
  );
}
