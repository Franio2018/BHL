// SOS po przytrzymaniu: „Cofnij (5)”, ankieta, ekran czekania ze stanem kanałów, pozycja dla 112,
// „✓ Sztab otrzymał”, „🚑 Ekipa w drodze” (W-05.2, W-05.6, W-05.7, W-05.9, W-06.7, W-15.1, W-15.2,
// W-49.1, INTERFEJS.md, pkt 3).
import { useEffect, useState, type ReactNode } from 'react';
import type { Nav } from '../App.tsx';
import { mesh } from '../api/index.ts';
import type { Fix } from '../api/mesh.ts';
import { CloseButtons } from '../components/CloseButtons.tsx';
import { SosSurvey } from '../components/SosSurvey.tsx';
import { UndoButton } from '../components/UndoButton.tsx';
import { VigilPanel } from '../components/Vigil.tsx';
import { useMesh, useMyReports, useNow } from '../hooks.ts';
import { hhmm } from '../labels.ts';
import { prefs } from '../prefs.ts';
import { channelRows, closedText, dictatePosition, relayedText } from '../situation.ts';

const surveyKey = (id: string) => `survey.${id.slice(0, 16)}`;

export function Sos({ id, nav }: { id: string; nav: Nav }) {
  const { bag, status, snapshots } = useMesh();
  const now = useNow(500);
  const mine = useMyReports(bag, now, snapshots).find((r) => r.item.event.id === id);
  const [surveyDone, setSurveyDone] = useState(() => prefs.get(surveyKey(id)) === '1');

  if (!mine) return <main className="screen sos-screen" />; // jeszcze się nie wczytało albo cofnięte

  if (mine.status === 'closed') {
    return (
      <main className="screen">
        <h1>✓ SOS ZAMKNIĘTE</h1>
        <p className="panel lead" role="status">
          {closedText(mine.closed!)}
          {mine.closed!.by === 'author' && ` (${hhmm(mine.closed!.at)})`}
        </p>
        <p className="lead">
          {mine.closed!.by === 'author'
            ? 'Sztab dostanie to przy najbliższym kontakcie. Jeśli znów potrzebujesz pomocy, nadaj nowe SOS.'
            : 'Sztab uznał sprawę za załatwioną. Jeśli znów potrzebujesz pomocy, nadaj nowe SOS.'}
        </p>
        <Footer nav={nav} />
      </main>
    );
  }

  if (mine.status === 'assigned') {
    return (
      <main className="screen assigned-screen">
        <h1>🚑 EKIPA W DRODZE</h1>
        <p className="lead">
          {mine.assigned!.teamName} · wysłana {hhmm(mine.assigned!.at)}
        </p>
        <p className="lead">Zostań na miejscu, jeśli możesz.</p>
        <VigilPanel />
        <DictatePosition now={now} />
        <Footer nav={nav}>
          <CloseButtons id={id} reasons={['safe']} />
        </Footer>
      </main>
    );
  }

  // Ankieta dopiero po czasie na cofnięcie: SOS już wychodzi, odpowiedzi idą osobno.
  if (mine.status !== 'held' && !surveyDone) {
    return (
      <main className="screen sos-screen">
        <h1>🆘 TWOJE SOS JEST NADAWANE</h1>
        <SosSurvey
          sosId={id}
          onDone={() => {
            prefs.set(surveyKey(id), '1');
            setSurveyDone(true);
          }}
        />
        <Footer nav={nav} />
      </main>
    );
  }

  const relayed = mine.item.relayedTo ?? 0;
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
        <section className="panel" aria-label="Kanały">
          <p className="lead">{relayed > 0 ? `${relayedText(relayed)}, czeka na sztab.` : 'Szukam drogi do sztabu…'}</p>
          <ul className="channels">
            {channelRows(status, mine.item).map((c) => (
              <li key={c.name}>
                <span>
                  {c.icon} {c.label}
                </span>
                <span className={`ch-${c.state}`}>{c.text}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <UndoButton id={id} holdUntil={mine.item.holdUntil} onUndone={() => nav({ name: 'home', notice: 'SOS cofnięte. Nic nie zostało wysłane.' })} />
      {mine.status !== 'held' && <VigilPanel />}
      {mine.status !== 'held' && <DictatePosition now={now} />}
      <Footer nav={nav}>{mine.status !== 'held' && <CloseButtons id={id} reasons={['safe', 'mistake']} />}</Footer>
    </main>
  );
}

/** „Twoja pozycja dla 112” (W-05.9): duże cyfry do podyktowania dyspozytorowi. */
function DictatePosition({ now }: { now: number }) {
  const [fix, setFix] = useState<Fix | undefined>();
  useEffect(() => {
    let alive = true;
    const read = () => void mesh.lastFix().then((f) => alive && setFix(f ?? undefined));
    read();
    const t = setInterval(read, 5_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  const p = dictatePosition(fix, now);
  return (
    <section className="panel dictate" aria-label="Twoja pozycja dla 112">
      <p className="muted">Twoja pozycja dla 112</p>
      {p ? (
        <>
          <p className="coords">
            {p.lat}
            <br />
            {p.lon}
          </p>
          <p className="muted">
            {p.acc} · {p.age}
          </p>
        </>
      ) : (
        <p className="lead">Brak pozycji. Opisz dyspozytorowi, gdzie jesteś.</p>
      )}
    </section>
  );
}

function Footer({ nav, children }: { nav: Nav; children?: ReactNode }) {
  return (
    <>
      <div className="spacer" />
      <a className="btn call wide" href="tel:112">
        📞 Zadzwoń 112
      </a>
      {children}
      <button className="btn wide" onClick={() => nav({ name: 'home' })}>
        ← Ekran główny
      </button>
    </>
  );
}
