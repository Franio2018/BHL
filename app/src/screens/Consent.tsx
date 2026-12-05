// Ekran zgód na starcie (W-01.3, INTERFEJS.md, pkt 1). Same zgody prosi warstwa mesh
// (Kotlin, A2); tu tylko jedno zdanie „po co” i przycisk.
import { useState } from 'react';
import { mesh } from '../api/index.ts';

export function Consent({ onDone }: { onDone: () => void }) {
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);

  const ask = async () => {
    setBusy(true);
    try {
      const p = await mesh.requestPermissions();
      if (p.nearby === 'granted' && p.location === 'granted') onDone();
      else setDenied(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="screen consent">
      <h1>ISKRA</h1>
      <p className="lead">
        ISKRA przekazuje zgłoszenia między telefonami bez internetu. Twój telefon pomaga innym, nawet gdy leży w kieszeni.
      </p>
      <ul className="reasons">
        <li>
          <strong>📡 Urządzenia w pobliżu / Bluetooth</strong>
          <span>żeby twoje zgłoszenie samo dotarło do ludzi obok</span>
        </li>
        <li>
          <strong>📍 Lokalizacja</strong>
          <span>żeby pomoc wiedziała, gdzie jesteś</span>
        </li>
      </ul>
      {denied && (
        <p className="warn" role="alert">
          Bez tych zgód telefon nie połączy się z innymi. Zgłoszenia zapiszą się, ale nie wyjdą z telefonu.
        </p>
      )}
      <button className="btn primary" disabled={busy} onClick={ask}>
        Zezwól i zacznij
      </button>
      {denied && (
        <button className="btn" onClick={onDone}>
          Dalej bez zgód
        </button>
      )}
    </main>
  );
}
