// Pasek sieci, zawsze widoczny (W-25.1), z przyciskiem 📞 112 (W-J3.2). Odświeża się ze zdarzeń wtyczki (`onChange`), a co 2 s
// także sam: koniec okna „Cofnij” zmienia „niosę” bez zdarzenia z wtyczki, a „X min temu” płynie.
// Wygląd: karta z ikoną anteny jak na makiecie 01 (`card`) albo wąski pasek na pozostałych ekranach (`compact`).
import { useEffect, useState } from 'react';
import { mesh } from '../api/index.ts';
import type { MeshStatus } from '../api/mesh.ts';
import { networkBar, waitingMine, type Waiting } from '../situation.ts';
import { Call112 } from './Call112.tsx';
import { Icon } from './icons.tsx';

/** Tekst paska zaczyna się od emoji stanu (📡 🌐 🔋); ikonę rysujemy sami, więc emoji zdejmujemy. */
const STATE_ICON: Record<string, 'antenna' | 'battery'> = { '🔋': 'battery' };

/**
 * `card` (ekran główny): 📞 112 jest w dolnym rzędzie (INTERFEJS.md, pkt 2); na niskim ekranie ten rząd znika,
 * a 112 pokazuje się w karcie (CSS `.home-112`, styles.css). `compact`: 112 zawsze w pasku.
 */
export function NetworkBar({ onOpen, variant = 'compact' }: { onOpen?: () => void; variant?: 'card' | 'compact' }) {
  const [s, setS] = useState<{ status: MeshStatus; waiting: Waiting; at: number }>();
  useEffect(() => {
    let alive = true;
    const refresh = () =>
      void Promise.all([mesh.status(), mesh.bag()]).then(([status, bag]) => {
        const at = Date.now();
        if (alive) setS({ status, waiting: waitingMine(bag, at), at });
      });
    refresh();
    const off = mesh.onChange(refresh);
    const t = setInterval(refresh, 2_000);
    return () => {
      alive = false;
      off();
      clearInterval(t);
    };
  }, []);
  const text = s ? networkBar(s.status, s.at, s.waiting) : '';
  const [lead = '', ...rest] = text.split(' ');
  const body = rest.join(' ');
  const online = s?.status.node.reachable ?? false;
  return (
    <div className={`net-bar net-${variant}${variant === 'card' ? ' home-112' : ''}`}>
      <button className="net-text" onClick={onOpen} title="Łączność">
        <Icon name={STATE_ICON[lead] ?? 'antenna'} size={variant === 'card' ? 28 : 22} tone={online ? 'ok' : 'map'} />
        <span role="status" aria-live="polite">
          <Emph text={body} />
        </span>
      </button>
      <Call112 inline />
    </div>
  );
}

/** „czeka na sztab: 1 SOS” pogrubione (jak „niosę 2” na makiecie 01). */
function Emph({ text }: { text: string }) {
  const parts = text.split(/(czeka na sztab: [^·]+?)(?= ·|$)/);
  return (
    <>
      {parts.map((p, i) => (i % 2 ? <strong key={i}>{p}</strong> : p))}
    </>
  );
}
