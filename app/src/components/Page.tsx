// Szkielet ekranu w stylu makiet (docs/makiety/, INTERFEJS.md): górny pasek (logo „ISKRA 2.0” albo
// „←” + tytuł), pasek sieci (zawsze widoczny, W-25.1), treść i dolny pasek 4 zakładek
// Główna · Mapa · Moje · Łączność. Ustawienia otwiera ⚙ na Głównej.
import { useEffect, useState, type ReactNode } from 'react';
import type { Nav, Screen } from '../App.tsx';
import { mesh } from '../api/index.ts';
import { Icon, type IconName } from './icons.tsx';
import { NetworkBar } from './NetworkBar.tsx';

export type Tab = 'home' | 'map' | 'mine' | 'net';

const TABS: { tab: Tab; label: string; icon: IconName; screen: Screen }[] = [
  { tab: 'home', label: 'Główna', icon: 'home', screen: { name: 'home' } },
  { tab: 'map', label: 'Mapa', icon: 'pin', screen: { name: 'nearby' } },
  { tab: 'mine', label: 'Moje', icon: 'person', screen: { name: 'mine' } },
  { tab: 'net', label: 'Łączność', icon: 'antenna', screen: { name: 'diagnostics' } },
];

export function Page({
  nav,
  title,
  back = { name: 'home' },
  onBack,
  tab,
  right,
  className,
  netBar = 'compact',
  battery,
  fit = false,
  children,
}: {
  nav: Nav;
  /** Bez tytułu: logo „ISKRA 2.0” (ekran główny). */
  title?: ReactNode;
  back?: Screen;
  /** Zamiast nawigacji do `back` (np. zapis przed wyjściem). */
  onBack?: () => void;
  /** Dolny pasek zakładek z tą zakładką aktywną; bez niego paska nie ma (ekrany 02–07, 11). */
  tab?: Tab;
  /** Prawa strona górnego paska (np. ⚙). */
  right?: ReactNode;
  className?: string;
  /** `card`: duża karta jak na makiecie 01; `compact`: wąski pasek z 📞 112 (W-J3.2). */
  netBar?: 'card' | 'compact';
  /** Bateria w pasku jak na makietach 01 i 08–11; domyślnie na ekranach z zakładkami i na głównym. */
  battery?: boolean;
  /** Ekran mieści się bez przewijania (Główna): strona ma wysokość ekranu, treść się dopasowuje. */
  fit?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`page ${tab ? 'has-tabs' : ''} ${fit ? 'fit' : ''}`}>
      <header className="head">
        <div className="topbar">
        {title === undefined ? (
          <div className="logo">
            <Icon name="bolt" size={30} tone="sos" />
            <span>ISKRA 2.0</span>
          </div>
        ) : (
          <>
            <button className="icon-btn" onClick={() => (onBack ? onBack() : nav(back))} aria-label="Wstecz">
              <Icon name="back" size={26} />
            </button>
            <h1 className="topbar-title">{title}</h1>
          </>
        )}
        <div className="topbar-right">
          {(battery ?? (tab !== undefined || title === undefined)) && <Battery />}
          {right}
        </div>
        </div>
        <NetworkBar variant={netBar} onOpen={() => nav({ name: 'diagnostics' })} />
      </header>
      <main className={`screen ${className ?? ''}`}>{children}</main>
      {tab && <TabBar nav={nav} active={tab} />}
    </div>
  );
}

function TabBar({ nav, active }: { nav: Nav; active: Tab }) {
  return (
    <nav className="tabbar" aria-label="Zakładki">
      {TABS.map((t) => (
        <button key={t.tab} className={`tab ${t.tab === active ? 'on' : ''}`} aria-current={t.tab === active ? 'page' : undefined} onClick={() => nav(t.screen)}>
          <Icon name={t.icon} size={28} />
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}

/** Bateria w górnym pasku (jak na makietach), tylko gdy wtyczka ją zna. */
function Battery() {
  const [level, setLevel] = useState<number>();
  useEffect(() => {
    let alive = true;
    const read = () => void mesh.battery().then((b) => alive && setLevel(b));
    read();
    const t = setInterval(read, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  if (level === undefined) return null;
  return (
    <span className="battery" aria-label={`Bateria ${level}%`}>
      {level}%
      <span className="battery-body" aria-hidden>
        <span style={{ width: `${Math.max(4, Math.min(100, level))}%` }} />
      </span>
    </span>
  );
}

