import { useEffect, useMemo, useState } from 'react';
import { mesh, trustedNodes } from './api/index.ts';
import type { BagItem, MeshStatus } from './api/mesh.ts';
import { phoneIncidents, type PhoneIncident } from './situation.ts';

export function useIncidents(bag: readonly BagItem[]): PhoneIncident[] {
  return useMemo(() => phoneIncidents(bag, trustedNodes), [bag]);
}

/** Torba i stan mesh, odświeżane po każdym zdarzeniu z warstwy mesh. */
export function useMesh(): { bag: BagItem[]; status?: MeshStatus; snapshots: Uint8Array[]; self?: string } {
  const [bag, setBag] = useState<BagItem[]>([]);
  const [status, setStatus] = useState<MeshStatus>();
  const [snapshots, setSnapshots] = useState<Uint8Array[]>([]);
  const [self, setSelf] = useState<string>();
  useEffect(() => {
    let alive = true;
    const refresh = (w?: 'bag' | 'status') => {
      if (w !== 'status') {
        void mesh.bag().then((b) => alive && setBag(b));
        void mesh.snapshots().then((s) => alive && setSnapshots(s));
      }
      if (w !== 'bag') void mesh.status().then((s) => alive && setStatus(s));
    };
    refresh();
    void mesh.identity().then((i) => alive && setSelf(i.publicKey));
    const off = mesh.onChange(refresh);
    return () => {
      alive = false;
      off();
    };
  }, []);
  return { bag, status, snapshots, self };
}

/** Bieżący czas, odświeżany co `ms` (odliczania, „X min temu”). */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
