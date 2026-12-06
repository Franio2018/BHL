// Ekran główny: trzy duże przyciski (W-J3.1, INTERFEJS.md, pkt 2, makieta 01). Zasada trzech pytań:
// ja jestem w niebezpieczeństwie → SOS; widzę zagrożenie → Zgłaszam; szukam pomocy → mapa.
import { useEffect, useState } from 'react';
import type { Nav } from '../App.tsx';
import { mesh } from '../api/index.ts';
import type { Fix } from '../api/mesh.ts';
import { HoldButton } from '../components/HoldButton.tsx';
import { Icon } from '../components/icons.tsx';
import { Page } from '../components/Page.tsx';
import { publishSos, vibrate } from '../create.ts';
import { currentRole } from './Settings.tsx';

export function Home({ nav, notice }: { nav: Nav; notice?: string }) {
  return (
    <Page
      nav={nav}
      tab="home"
      netBar="card"
      fit
      className="home"
      right={
        <button className="icon-btn" onClick={() => nav({ name: 'settings' })} aria-label="Ustawienia">
          <Icon name="gear" size={28} />
        </button>
      }
    >
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <HoldButton
        key={notice ?? ''} // po komunikacie o błędzie przycisk znowu przyjmuje przytrzymanie
        className="sos-hold"
        onHold={async () => {
          vibrate([80, 60, 200]);
          try {
            const id = await publishSos(); // zapis w torbie przed ekranem sukcesu (W-05.3)
            nav({ name: 'sos', id });
          } catch {
            // audyt UI, D4: bez zapisu nie ma sukcesu; mówimy to wprost
            nav({ name: 'home', notice: 'Nie udało się zapisać SOS. Przytrzymaj jeszcze raz albo dzwoń 112.' });
          }
        }}
        sub="dla ciebie lub osoby obok"
      >
        <Icon name="warning" size={72} className="sos-warn" />
        <span className="sos-word">SOS</span>
        <span className="sos-label">POTRZEBUJĘ POMOCY</span>
      </HoldButton>
      <button className="btn big report" onClick={() => nav({ name: 'report' })}>
        <Icon name="megaphone" size={36} />
        ZGŁASZAM
      </button>
      <button className="btn big map" onClick={() => nav({ name: 'nearby' })}>
        <Icon name="pin" size={34} />
        WODA / PRĄD / SCHRONIENIE
      </button>
      {currentRole() === 'operator' && (
        <button className="btn outline wide" onClick={() => nav({ name: 'operator' })}>
          <Icon name="box" size={26} tone="report" />
          Mój punkt: zapasy i osoby
        </button>
      )}
      <div className="home-row">
        <FixTile />
        <a className="btn tile-btn" href="tel:112" aria-label="Zadzwoń pod numer alarmowy 112">
          <Icon name="phone" size={30} />
          <strong className="call-num">112</strong>
        </a>
      </div>
    </Page>
  );
}

/** „Pozycja ±20 m” (makieta 01): dokładność ostatniego fixu GPS; SOS na niego nie czeka (W-05.4). */
function FixTile() {
  const [fix, setFix] = useState<Fix>();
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
  return (
    <div className="btn tile-btn static" role="status">
      <Icon name="pin" size={28} tone="sos" />
      {fix ? `Pozycja ±${Math.round(fix.accuracy)} m` : 'Brak pozycji'}
    </div>
  );
}
