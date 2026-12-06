// Kreator zgód (W-01.4, INTERFEJS.md, pkt 1; PROTOKOL_MESH.md, pkt 10). Czysta logika kroków,
// ekran w screens/Consent.tsx. Każda zgoda: jedno zdanie „po co”.
import type { PermissionKind, PermissionsState } from './api/mesh.ts';

export type ConsentStep = {
  kind: PermissionKind;
  icon: string;
  title: string;
  why: string;
  /** Odmowa nie blokuje dalszych kroków i nie pokazuje ostrzeżenia. */
  optional?: boolean;
  /** Co się nie stanie bez tej zgody (po odmowie wymaganej). */
  ifDenied?: string;
};

export const CONSENT_STEPS: readonly ConsentStep[] = [
  {
    kind: 'nearby',
    icon: '📡',
    title: 'Urządzenia w pobliżu / Bluetooth',
    why: 'żeby twoje zgłoszenie samo dotarło do ludzi obok',
    ifDenied: 'Bez tego telefon nie połączy się z innymi: zgłoszenia zapiszą się, ale nie wyjdą z telefonu.',
  },
  {
    kind: 'location',
    icon: '📍',
    title: 'Lokalizacja',
    why: 'żeby pomoc wiedziała, gdzie jesteś',
    ifDenied: 'Bez tego zgłoszenia pójdą bez pozycji („miejsce nieznane”).',
  },
  {
    kind: 'notifications',
    icon: '🔔',
    title: 'Powiadomienia',
    why: 'żeby ISKRA mogła działać w tle',
    ifDenied: 'Bez tego ISKRA nie pokaże, że ekipa jest w drodze, gdy ekran jest zgaszony.',
  },
  {
    kind: 'battery',
    icon: '🔋',
    title: 'Bez optymalizacji baterii',
    why: 'żeby telefon nie wyłączał ISKRY',
    ifDenied: 'Telefon może uśpić ISKRĘ w kieszeni i przestanie przekazywać zgłoszenia innych.',
  },
  {
    kind: 'sms',
    icon: '✉️',
    title: 'SMS (opcjonalnie)',
    why: 'żeby wysłać SOS SMS-em, gdy w pobliżu nie ma nikogo',
    optional: true,
  },
];

/** Na Samsungu sama zgoda nie wystarcza (SPRZET_I_SRODOWISKO.md, pkt 4). */
export const SAMSUNG_STEPS = [
  'Ustawienia → Pielęgnacja urządzenia → Bateria',
  'Limity użycia w tle → Aplikacje nigdy nieusypiane',
  '+ → zaznacz ISKRA → Dodaj',
] as const;

export function isSamsung(userAgent: string): boolean {
  return /samsung|\bSM-[A-Z0-9]+/i.test(userAgent);
}

/**
 * Kroki do pokazania: zgody jeszcze nie dane, o które nie pytaliśmy w tym przejściu kreatora.
 * Zgody już dane (np. po ponownej instalacji) pomijamy. Pomijamy też zgody, których stanu wtyczka
 * nie zna (`undefined`): o nie nie umie zapytać, więc krok kończyłby się zawsze „odmową” (audyt UI, W2).
 */
export function pendingSteps(state: PermissionsState, asked: ReadonlySet<PermissionKind>): ConsentStep[] {
  return CONSENT_STEPS.filter((s) => state[s.kind] !== undefined && state[s.kind] !== 'granted' && !asked.has(s.kind));
}

/** Wymagane zgody, których brakuje (do podsumowania po kreatorze). Bez zgód nieznanych wtyczce. */
export function missingRequired(state: PermissionsState): ConsentStep[] {
  return CONSENT_STEPS.filter((s) => !s.optional && state[s.kind] !== undefined && state[s.kind] !== 'granted');
}
