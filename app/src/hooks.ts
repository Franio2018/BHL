import { useEffect, useMemo, useState } from 'react';
import { mesh, trustedNodes } from './api/index.ts';
import { seedAuthors, seedEvents } from './api/seed.ts';
import type { BagItem, Fix, MeshStatus } from './api/mesh.ts';
import { myReports, phoneIncidents, phonePoints, phoneSituation, type MyReport, type PhoneIncident } from './situation.ts';
import type { PointState } from '@iskra/core';

// Obraz sytuacji = merge(migawki, torba) (W-12.3). `snapshots` z useMesh().
const NO_SNAPS: Uint8Array[] = [];

export function usePoints(bag: readonly BagItem[], snapshots: readonly Uint8Array[] = NO_SNAPS): PointState[] {
  return useMemo(() => phonePoints(bag, seedEvents, seedAuthors, snapshots, trustedNodes), [bag, snapshots]);
}

export function useIncidents(bag: readonly BagItem[], snapshots: readonly Uint8Array[] = NO_SNAPS): PhoneIncident[] {
  return useMemo(() => phoneIncidents(bag, trustedNodes, seedEvents, snapshots), [bag, snapshots]);
}

export function useMyReports(bag: readonly BagItem[], now: number, snapshots: readonly Uint8Array[] = NO_SNAPS): MyReport[] {
  const situation = useMemo(() => phoneSituation(bag, trustedNodes, seedEvents, snapshots), [bag, snapshots]);
  const list = useIncidents(bag, snapshots);
  return useMemo(() => myReports(bag, trustedNodes, now, seedEvents, list, situation), [bag, now, list, situation]);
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

/** Ostatni fix GPS telefonu (odświeżany co `ms`); `undefined`, póki go nie ma. */
export function useMyFix(ms = 5_000): Fix | undefined {
  const [fix, setFix] = useState<Fix | undefined>();
  useEffect(() => {
    let alive = true;
    const read = () => void mesh.lastFix().then((f) => alive && setFix(f ?? undefined));
    read();
    const t = setInterval(read, ms);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [ms]);
  return fix;
}
