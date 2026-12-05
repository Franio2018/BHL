// Ekran główny: trzy duże przyciski (W-J3.1, INTERFEJS.md, pkt 2). Zasada trzech pytań:
// ja jestem w niebezpieczeństwie → SOS; widzę zagrożenie → Zgłaszam; szukam pomocy → mapa.
import type { Nav } from '../App.tsx';
import { HoldButton } from '../components/HoldButton.tsx';
import { publishSos, vibrate } from '../create.ts';
import { currentRole } from './Settings.tsx';

export function Home({ nav, notice }: { nav: Nav; notice?: string }) {
  return (
    <main className="home">
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <HoldButton
        className="big sos"
        onHold={async () => {
          vibrate([80, 60, 200]);
          const id = await publishSos(); // zapis w torbie przed ekranem sukcesu (W-05.3)
          nav({ name: 'sos', id });
        }}
      >
        <span className="big-label">🆘 POTRZEBUJĘ POMOCY</span>
        <span className="big-sub">dla ciebie lub osoby obok</span>
      </HoldButton>
      <button className="big report" onClick={() => nav({ name: 'report' })}>
        <span className="big-label">⚠️ ZGŁASZAM</span>
      </button>
      <button className="big map" onClick={() => nav({ name: 'nearby' })}>
        <span className="big-label">🗺️ WODA / PRĄD / SCHRONIENIE</span>
      </button>
      {currentRole() === 'operator' && (
        <button className="btn wide" onClick={() => nav({ name: 'operator' })}>
          📦 Mój punkt: zapasy i osoby
        </button>
      )}
      <nav className="bottom">
        <button className="btn" onClick={() => nav({ name: 'mine' })}>
          📋 Moje
        </button>
        <a className="btn call" href="tel:112">
          📞 112
        </a>
        <button className="btn gear" onClick={() => nav({ name: 'settings' })} aria-label="Ustawienia">
          ⚙
        </button>
      </nav>
    </main>
  );
}
