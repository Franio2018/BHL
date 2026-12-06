// SOS po przytrzymaniu: „Cofnij (5)”, ankieta, ekran czekania ze stanem kanałów, pozycja dla 112,
// „✓ Sztab otrzymał”, „🚑 Ekipa w drodze” (W-05.2, W-05.6, W-05.7, W-05.9, W-06.7, W-15.1, W-15.2,
// W-49.1, INTERFEJS.md, pkt 3). Układ z makiet 02–05.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Nav } from '../App.tsx';
import { mesh } from '../api/index.ts';
import type { Fix } from '../api/mesh.ts';
import { CloseButtons } from '../components/CloseButtons.tsx';
import { vibrate } from '../create.ts';
import { Icon, LINK_ICON } from '../components/icons.tsx';
import { Page } from '../components/Page.tsx';
import { SosSurvey } from '../components/SosSurvey.tsx';
import { Countdown, UndoButton } from '../components/UndoButton.tsx';
import { VigilPanel } from '../components/Vigil.tsx';
import { useMesh, useMyReports, useNow } from '../hooks.ts';
import { hhmm } from '../labels.ts';
import { prefs } from '../prefs.ts';
import { channelRows, closedText, dictatePosition, relayedText } from '../situation.ts';

const surveyKey = (id: string) => `survey.${id.slice(0, 16)}`;

/**
 * Krótka wibracja przy każdej sekundzie odliczania SOS (4, 3, 2, 1): telefon w ręku daje znać, że SOS
 * zaraz wyjdzie i że jeszcze można cofnąć. Pierwszej sekundy nie ma, bo wtedy kończy się wibracja
 * przytrzymania (Home). Po cofnięciu albo wysłaniu komponent znika, więc wibracja się kończy.
 */
function CountdownPulse({ left }: { left: number }) {
  const prev = useRef(left);
  useEffect(() => {
    if (left > 0 && left < prev.current) vibrate(120);
    prev.current = left;
  }, [left]);
  return null;
}

export function Sos({ id, nav }: { id: string; nav: Nav }) {
  const { bag, status, snapshots } = useMesh();
  const now = useNow(500);
  const mine = useMyReports(bag, now, snapshots).find((r) => r.item.event.id === id);
  const [surveyDone, setSurveyDone] = useState(() => prefs.get(surveyKey(id)) === '1');

  if (!mine) return <Page nav={nav} title="SOS" className="sos-screen">{null}</Page>; // jeszcze się nie wczytało albo cofnięte

  if (mine.status === 'closed') {
    return (
      <Page nav={nav} title="SOS" className="sos-screen center">
        <div className="hero-disc ok" aria-hidden>
          <Icon name="check" size={88} />
        </div>
        <h2 className="hero-title">SOS ZAMKNIĘTE</h2>
        <p className="card lead ok-text" role="status">
          {closedText(mine.closed!)}
          {mine.closed!.by === 'author' && ` (${hhmm(mine.closed!.at)})`}
        </p>
        <p className="lead">
          {mine.closed!.by === 'author'
            ? 'Sztab dostanie to przy najbliższym kontakcie. Jeśli znów potrzebujesz pomocy, nadaj nowe SOS.'
            : 'Sztab uznał sprawę za załatwioną. Jeśli znów potrzebujesz pomocy, nadaj nowe SOS.'}
        </p>
        <Footer />
      </Page>
    );
  }

  if (mine.status === 'assigned') {
    return (
      <Page nav={nav} title="EKIPA W DRODZE" className="sos-screen">
        <TeamBanner teamName={mine.assigned!.teamName} at={mine.assigned!.at} sent />
        <p className="lead center-text">Zostań na miejscu, jeśli możesz.</p>
        <VigilPanel />
        <DictatePosition now={now} label="Twoja pozycja dla ekipy i 112:" />
        <Footer>
          <CloseButtons id={id} reasons={['safe']} />
        </Footer>
      </Page>
    );
  }

  // Ankieta dopiero po czasie na cofnięcie: SOS już wychodzi, odpowiedzi idą osobno.
  if (mine.status !== 'held' && !surveyDone) {
    return (
      <Page nav={nav} title="Twoje SOS jest nadawane" className="sos-screen">
        <SosSurvey
          sosId={id}
          onDone={() => {
            prefs.set(surveyKey(id), '1');
            setSurveyDone(true);
          }}
        />
      </Page>
    );
  }

  if (mine.status === 'held') {
    const left = mine.item.holdUntil ? Math.max(0, Math.ceil((mine.item.holdUntil - now) / 1000)) : 0;
    return (
      <Page nav={nav} title={left ? `Wysyłam SOS za ${left} s` : 'SOS'} className="sos-screen center sos-held">
        <div className="hero-disc sos" aria-hidden>
          <Icon name="warning" size={100} />
        </div>
        <p className="lead center-text">Nic nie wyszło jeszcze z telefonu. Jeśli to pomyłka, cofnij.</p>
        <Countdown holdUntil={mine.item.holdUntil} />
        <CountdownPulse left={left} />
        <UndoButton id={id} holdUntil={mine.item.holdUntil} onUndone={() => nav({ name: 'home', notice: 'SOS cofnięte. Nic nie zostało wysłane.' })} />
      </Page>
    );
  }

  const relayed = mine.item.relayedTo ?? 0;
  return (
    <Page nav={nav} title="SOS" className="sos-screen">
      <div className="banner sos" role="status">
        <span className="sos-chip">SOS</span>
        <strong>TWOJE SOS JEST NADAWANE</strong>
      </div>
      {mine.status === 'delivered' && (
        <p className="card lead ok-text with-icon" role="status">
          <Icon name="check" size={28} tone="ok" />
          <span>Sztab otrzymał twoje SOS ({hhmm(mine.deliveredAt!)}). Zostań na miejscu, jeśli możesz.</span>
        </p>
      )}
      {mine.status === 'waiting' && (
        <section className="card rows" aria-label="Kanały">
          <p className="rows-head">{relayed > 0 ? `${relayedText(relayed)}, czeka na sztab.` : 'Szukam drogi do sztabu…'}</p>
          <ul className="channels">
            {channelRows(status, mine.item).map((c) => (
              <li key={c.name} className="row-item">
                <Icon name={LINK_ICON[c.name].name} tone={LINK_ICON[c.name].tone} size={30} />
                <span className="row-main">{c.label}</span>
                <span className={`row-end ch-${c.state}`}>{c.text}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <VigilPanel />
      <DictatePosition now={now} />
      <Footer>
        <CloseButtons id={id} reasons={['safe', 'mistake']} />
      </Footer>
    </Page>
  );
}

/** Zielony nagłówek „Ekipa w drodze” (makiety 05 i 10). */
export function TeamBanner({ teamName, at, sent = false }: { teamName: string; at: number; sent?: boolean }) {
  return (
    <div className="banner ok" role="status">
      <Icon name="ambulance" size={56} />
      <span className="banner-text">
        <strong>EKIPA W DRODZE</strong>
        <span>
          {teamName} · {sent ? 'wysłana ' : ''}
          {hhmm(at)}
        </span>
      </span>
    </div>
  );
}

/** „Twoja pozycja dla 112” (W-05.9): duże cyfry do podyktowania dyspozytorowi. */
function DictatePosition({ now, label = 'Twoja pozycja dla 112:' }: { now: number; label?: string }) {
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
    <section className="card dictate with-icon" aria-label={label.replace(/:$/, '')}>
      <Icon name="pin" size={34} tone="text" />
      <div>
        <p className="dictate-label">{label}</p>
        {p ? (
          <>
            <p className="coords">
              {p.lat} {p.lon} <span className="acc">{p.acc}</span>
            </p>
            <p className="muted">({p.age})</p>
          </>
        ) : (
          <p className="lead">Brak pozycji. Opisz dyspozytorowi, gdzie jesteś.</p>
        )}
      </div>
    </section>
  );
}

function Footer({ children }: { children?: ReactNode }) {
  return (
    <div className="actions">
      <a className="btn danger wide tall" href="tel:112">
        <Icon name="phone" size={32} />
        Zadzwoń 112
      </a>
      {children}
    </div>
  );
}
