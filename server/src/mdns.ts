// mDNS: węzeł ogłasza się jako _iskra._tcp, żeby telefon sam go znalazł w sieci lokalnej (W-17.5, N-13).
// TXT: v=1 (wersja protokołu), node=<klucz publiczny hex>, path=/api/sync.
// Na demo wyłącz Docker i ZeroTier albo ustaw ISKRA_MDNS_IFACE=<IP karty Wi-Fi> (dodatkowe karty mylą mDNS).
import { Bonjour, type Service } from 'bonjour-service';

export const MDNS_TYPE = 'iskra'; // → _iskra._tcp.local

export type Advertisement = { stop: () => Promise<void> };

export function advertise(o: { port: number; publicKey: string; iface?: string; onError?: (e: Error) => void }): Advertisement {
  const bonjour = new Bonjour(o.iface ? ({ interface: o.iface } as object) : {}, (e: Error) => o.onError?.(e));
  bonjour.publish({
    name: `ISKRA ${o.publicKey.slice(0, 8)}`,
    type: MDNS_TYPE,
    protocol: 'tcp',
    port: o.port,
    txt: { v: '1', node: o.publicKey, path: '/api/sync' },
    disableIPv6: true,
  });
  return {
    stop: () =>
      new Promise<void>((resolve) => {
        bonjour.unpublishAll(() => bonjour.destroy(() => resolve()));
      }),
  };
}

export type FoundNode = { name: string; host: string; addresses: string[]; port: number; node?: string };

/** Szuka węzłów przez `ms` (narzędzie do diagnostyki i testów; telefon robi to w NodeLink). */
export function findNodes(ms = 3000, iface?: string): Promise<FoundNode[]> {
  const bonjour = new Bonjour(iface ? ({ interface: iface } as object) : {});
  const found = new Map<string, FoundNode>();
  const browser = bonjour.find({ type: MDNS_TYPE, protocol: 'tcp' }, (s: Service) => {
    found.set(s.name, {
      name: s.name,
      host: s.host,
      addresses: (s.addresses ?? []).filter((a: string) => a.includes('.')),
      port: s.port,
      node: (s.txt as Record<string, string> | undefined)?.node,
    });
  });
  return new Promise((resolve) =>
    setTimeout(() => {
      browser.stop();
      bonjour.destroy();
      resolve([...found.values()]);
    }, ms),
  );
}
