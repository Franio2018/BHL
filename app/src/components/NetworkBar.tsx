// Pasek sieci, zawsze widoczny (W-25.1). Odświeża się ze zdarzeń wtyczki (`onChange`), a co 2 s
// także sam: koniec okna „Cofnij” zmienia „niosę” bez zdarzenia z wtyczki, a „X min temu” płynie.
import { useEffect, useState } from 'react';
import { mesh } from '../api/index.ts';
import type { MeshStatus } from '../api/mesh.ts';
import { networkBar } from '../situation.ts';

export function NetworkBar() {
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
  if (!s) return null;
  return (
    <div className="net-bar" role="status" aria-live="polite">
      {networkBar(s.status, s.at)}
    </div>
  );
}
