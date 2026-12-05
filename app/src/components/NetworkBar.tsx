// Pasek sieci, zawsze widoczny (W-25.1), z przyciskiem 📞 112 (W-J3.2). Odświeża się ze zdarzeń wtyczki (`onChange`), a co 2 s
// także sam: koniec okna „Cofnij” zmienia „niosę” bez zdarzenia z wtyczki, a „X min temu” płynie.
import { useEffect, useState } from 'react';
import { mesh } from '../api/index.ts';
import type { MeshStatus } from '../api/mesh.ts';
import { networkBar } from '../situation.ts';
import { Call112 } from './Call112.tsx';

/** `show112`: na ekranie głównym 112 jest w dolnym rzędzie (INTERFEJS.md, pkt 2), więc w pasku go nie dublujemy. */
export function NetworkBar({ show112 = true, onOpen }: { show112?: boolean; onOpen?: () => void }) {
  const [s, setS] = useState<{ status: MeshStatus; at: number }>();
  useEffect(() => {
    let alive = true;
    const refresh = () => void mesh.status().then((status) => alive && setS({ status, at: Date.now() }));
    refresh();
    const off = mesh.onChange(refresh);
    const t = setInterval(refresh, 2_000);
    return () => {
      alive = false;
      off();
      clearInterval(t);
    };
  }, []);
  return (
    <div className="net-bar">
      <button className="net-text" onClick={onOpen} title="Diagnostyka sieci">
        <span role="status" aria-live="polite">
          {s ? networkBar(s.status, s.at) : ''}
        </span>
      </button>
      {show112 && <Call112 inline />}
    </div>
  );
}
