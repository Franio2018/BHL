// Strażnik dosyłania pozycji (W-05.4): co kilka sekund i po każdej zmianie torby sprawdza, czy jest świeży
// fix i czy któreś moje zgłoszenie wyszło bez pozycji. Wtedy publikuje `LOCATION_UPDATE`. Nic nie rysuje.
import { useEffect } from 'react';
import { fromHex, toPos } from '@iskra/core';
import { mesh } from '../api/index.ts';
import { useMesh, useNow } from '../hooks.ts';
import { locationFollowUps } from '../locfollow.ts';

/** Zgłoszenia, dla których publikacja już trwa (torba odświeża się asynchronicznie). */
const inFlight = new Set<string>();

async function sendFollowUps(bag: Parameters<typeof locationFollowUps>[0]): Promise<void> {
  const fix = await mesh.lastFix();
  const ids = locationFollowUps(bag, fix, Date.now()).filter((id) => !inFlight.has(id));
  if (!fix || ids.length === 0) return;
  const pos = toPos(fix.lat, fix.lon, fix.accuracy, fix.ts);
  for (const id of ids) {
    inFlight.add(id);
    try {
      await mesh.publish({ type: 'LOCATION_UPDATE', data: { ref: fromHex(id), pos } });
    } catch {
      inFlight.delete(id); // spróbujemy przy następnym sprawdzeniu
    }
  }
}

export function LocationFollowUp() {
  const { bag } = useMesh();
  const now = useNow(5_000);
  useEffect(() => {
    void sendFollowUps(bag);
  }, [bag, now]);
  return null;
}
