// Ekran główny: trzy duże przyciski (W-J3.1, INTERFEJS.md, pkt 2). Zasada trzech pytań:
// ja jestem w niebezpieczeństwie → SOS; widzę zagrożenie → Zgłaszam; szukam pomocy → mapa.
import type { Nav } from '../App.tsx';

export function Home({ nav }: { nav: Nav }) {
  return (
    <main className="home">
      <button className="big sos" onClick={() => nav({ name: 'todo', title: 'SOS' })}>
        <span className="big-label">🆘 POTRZEBUJĘ POMOCY</span>
        <span className="big-sub">dla ciebie lub osoby obok</span>
      </button>
      <button className="big report" onClick={() => nav({ name: 'todo', title: 'Zgłaszam' })}>
        <span className="big-label">⚠️ ZGŁASZAM</span>
      </button>
      <button className="big map" onClick={() => nav({ name: 'todo', title: 'Mapa' })}>
        <span className="big-label">🗺️ WODA / PRĄD / SCHRONIENIE</span>
      </button>
      <nav className="bottom">
        <a className="btn call" href="tel:112">
          📞 112
        </a>
      </nav>
    </main>
  );
}
