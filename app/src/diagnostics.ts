// Ekran diagnostyczny (W-25.2, FUNKCJE.md, pkt 1): stan łączy, liczniki odebranych, wysłanych
// i odrzuconych (z wtyczki), zawartość torby. Czysta funkcja; ekran w screens/Diagnostics.tsx.
import type { BagItem, Fix, LinkName, LinkState, MeshStatus, PermissionsState } from './api/mesh.ts';
import { ago, hhmm } from './labels.ts';

export type DiagRow = { label: string; value: string; warn?: boolean };
export type DiagSection = { title: string; rows: DiagRow[] };

const MODE = { active: 'aktywny', standby: 'czuwanie', saver: 'oszczędny', beacon: 'latarnia' } as const;
const LINK: Record<LinkName, string> = { mesh: '📡 Telefony obok', node: '🌐 Węzeł / internet', lora: '📻 LoRa', sms: '✉️ SMS', beacon: '🔦 Latarnia' };
const LINK_STATE: Record<LinkState, string> = { off: 'wyłączone', idle: 'czeka', working: 'działa', error: 'błąd' };
const PERM = { nearby: 'Urządzenia w pobliżu', location: 'Lokalizacja', notifications: 'Powiadomienia', battery: 'Bez oszczędzania baterii', sms: 'SMS' } as const;
const PERM_VALUE = { granted: '✓ jest', denied: '✕ brak', prompt: 'nie pytano' } as const;

/**
 * Błąd łącza po polsku. `fetch` w WebView zgłasza po angielsku („Failed to fetch”, „NetworkError…”,
 * „Load failed”), gdy węzła nie ma w sieci; mieszkaniec ma zobaczyć, co to znaczy, a nie tekst przeglądarki.
 */
export function linkError(detail: string | undefined): string | undefined {
  if (!detail) return undefined;
  return /failed to fetch|networkerror|load failed|network request failed/i.test(detail) ? 'brak połączenia z węzłem' : detail;
}

export function diagnostics(o: {
  status: MeshStatus;
  bag: readonly BagItem[];
  snapshots: number;
  permissions?: PermissionsState;
  fix?: Fix;
  publicKey?: string;
  now: number;
}): DiagSection[] {
  const { status: s, bag, now } = o;
  const byType = new Map<string, number>();
  for (const b of bag) byType.set(b.event.type, (byType.get(b.event.type) ?? 0) + 1);
  const own = bag.filter((b) => b.own).length;

  const links = (Object.keys(LINK) as LinkName[]).map((name): DiagRow => {
    const l = s.links.find((x) => x.name === name);
    const state = l ? LINK_STATE[l.state] : 'brak';
    const detail = l?.state === 'error' ? linkError(l.detail) : l?.detail;
    return { label: LINK[name], value: detail ? `${state} · ${detail}` : state, ...(l?.state === 'error' ? { warn: true } : {}) };
  });

  const perms: DiagRow[] = o.permissions
    ? (Object.keys(PERM) as (keyof typeof PERM)[])
        .filter((k) => o.permissions![k] !== undefined)
        .map((k) => ({ label: PERM[k], value: PERM_VALUE[o.permissions![k]!], ...(o.permissions![k] === 'denied' && k !== 'sms' ? { warn: true } : {}) }))
    : [];

  return [
    {
      title: 'Sieć',
      rows: [
        { label: 'Tryb', value: MODE[s.mode] },
        { label: 'Telefony obok', value: String(s.peersNearby) },
        {
          label: 'Sztab',
          value: s.node.reachable ? 'połączono' : s.node.lastAckAt ? `ostatnio ${hhmm(s.node.lastAckAt)} (${ago(now - s.node.lastAckAt)})` : 'jeszcze bez kontaktu',
        },
      ],
    },
    { title: 'Łącza', rows: links },
    {
      title: 'Liczniki',
      rows: [
        { label: 'Odebrane', value: String(s.counters.received) },
        { label: 'Wysłane', value: String(s.counters.sent) },
        // fałszywki (zmieniony bajt, NODE_ACK / ASSIGN od obcego klucza) i zdarzenia spoza formatu (T-FORGE)
        { label: 'Odrzucone', value: String(s.counters.rejected), ...(s.counters.rejected > 0 ? { warn: true } : {}) },
      ],
    },
    {
      title: 'Torba',
      rows: [
        { label: 'Zdarzenia', value: `${bag.length} (moje ${own})` },
        { label: 'Niosę dla innych', value: s.carryingSos ? `${s.carrying} (${s.carryingSos} SOS)` : String(s.carrying) },
        { label: 'Według typu', value: [...byType].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([t, n]) => `${t} ${n}`).join(' · ') || '—' },
        { label: 'Migawki węzłów', value: String(o.snapshots) },
      ],
    },
    {
      title: 'Telefon',
      rows: [
        { label: 'GPS', value: o.fix ? `±${Math.round(o.fix.accuracy)} m, ${ago(now - o.fix.ts)}` : 'brak pozycji', ...(o.fix ? {} : { warn: true }) },
        ...(o.publicKey ? [{ label: 'Mój klucz', value: `${o.publicKey.slice(0, 8)}…${o.publicKey.slice(-4)}` }] : []),
        ...perms,
      ],
    },
  ];
}
