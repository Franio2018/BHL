// SOS po przytrzymaniu: „Cofnij (5)”, ekran czekania, „✓ Sztab otrzymał”, „🚑 Ekipa w drodze”
// (W-05.2, W-05.6, W-15.1, W-15.2, INTERFEJS.md, pkt 3).
import type { Nav } from '../App.tsx';
import { UndoButton } from '../components/UndoButton.tsx';
import { useMesh, useMyReports, useNow } from '../hooks.ts';
import { hhmm, plural } from '../labels.ts';

export function Sos({ id, nav }: { id: string; nav: Nav }) {
  const { bag, status, snapshots } = useMesh();
  const now = useNow(500);
  const mine = useMyReports(bag, now, snapshots).find((r) => r.item.event.id === id);
  const peers = status?.peersNearby ?? 0;

  if (!mine) return <main className="screen sos-screen" />; // jeszcze się nie wczytało albo cofnięte

  if (mine.status === 'assigned') {
    return (
      <main className="screen assigned-screen">
        <h1>🚑 EKIPA W DRODZE</h1>
        <p className="lead">
          {mine.assigned!.teamName} · wysłana {hhmm(mine.assigned!.at)}
        </p>
        <p className="lead">Zostań na miejscu, jeśli możesz.</p>
        <Footer nav={nav} />
      </main>
    );
  }

  return (
    <main className="screen sos-screen">
      <h1>🆘 {mine.status === 'held' ? 'SOS ZAPISANE' : 'TWOJE SOS JEST NADAWANE'}</h1>
      {mine.status === 'held' && <p className="lead">Nic nie wyszło jeszcze z telefonu. Jeśli to pomyłka, cofnij.</p>}
      {mine.status === 'delivered' && (
        <p className="panel lead ok-text" role="status">
          ✓ Sztab otrzymał twoje SOS ({hhmm(mine.deliveredAt!)}). Zostań na miejscu, jeśli możesz.
        </p>
      )}
      {mine.status === 'waiting' && (
        <section className="panel">
          <p className="lead">{peers === 0 ? 'Szukam telefonów obok…' : 'Przekazuję telefonom obok.'}</p>
          <p className="row">
            <span>📡 Telefony obok</span>
            <strong className="count">{peers}</strong>
          </p>
          {peers > 0 && <p className="muted">{`${peers} ${plural(peers, 'telefon', 'telefony', 'telefonów')} w zasięgu`}</p>}
        </section>
      )}
      <UndoButton id={id} holdUntil={mine.item.holdUntil} onUndone={() => nav({ name: 'home', notice: 'SOS cofnięte. Nic nie zostało wysłane.' })} />
      <Footer nav={nav} />
    </main>
  );
}

function Footer({ nav }: { nav: Nav }) {
  return (
    <>
      <div className="spacer" />
      <a className="btn call wide" href="tel:112">
        📞 Zadzwoń 112
      </a>
      <button className="btn wide" onClick={() => nav({ name: 'home' })}>
        ← Ekran główny
      </button>
    </>
  );
}
