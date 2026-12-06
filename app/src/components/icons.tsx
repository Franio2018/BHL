// Ikony w stylu makiet 01–07 (docs/makiety/): pełne, kolorowe, inline SVG. Bez czcionek i bez sieci
// (aplikacja działa offline). Kolor sensu przychodzi z CSS (`currentColor`) albo z klasy `.ic-*`.
import type { ReactElement } from 'react';
import type { HazardCategory, PointKind } from '@iskra/core';
import type { LinkName } from '../api/mesh.ts';

export type IconName =
  | 'bolt' | 'gear' | 'back' | 'chevron' | 'home' | 'pin' | 'person' | 'antenna' | 'phone' | 'megaphone'
  | 'warning' | 'clock' | 'undo' | 'shield' | 'check' | 'info' | 'cross' | 'ambulance' | 'flame' | 'drop'
  | 'house' | 'cylinder' | 'barrier' | 'car' | 'dots' | 'heart' | 'pharmacy' | 'contacts' | 'server' | 'lora'
  | 'sms' | 'lantern' | 'bluetooth' | 'mobile' | 'building' | 'bell' | 'battery' | 'box' | 'leaf' | 'deny';

const P: Record<IconName, ReactElement> = {
  bolt: <path d="M13.5 1.5 4 13.5h6.5L9 22.5l10.5-13H13z" />,
  gear: (
    <path d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3.3h-4l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)" />
  ),
  back: <path d="M15.5 4 7.5 12l8 8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />,
  chevron: <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />,
  home: <path d="M3 11 12 3l9 8M5.5 9.5V21h4.5v-6h4v6h4.5V9.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />,
  pin: <path d="M12 1.5a7.5 7.5 0 0 0-7.5 7.5c0 5.6 7.5 13.5 7.5 13.5S19.5 14.6 19.5 9A7.5 7.5 0 0 0 12 1.5zm0 10.2a2.8 2.8 0 1 1 0-5.6 2.8 2.8 0 0 1 0 5.6z" />,
  person: <path d="M12 12a4.6 4.6 0 1 0 0-9.2 4.6 4.6 0 0 0 0 9.2zm0 2.2c-4.6 0-8.5 2.4-8.5 5.6V22h17v-2.2c0-3.2-3.9-5.6-8.5-5.6z" />,
  antenna: (
    <g fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 10.5 7.5 22M12 10.5l4.5 11.5M9 18.2h6M6 4.5a8.4 8.4 0 0 0 0 10.5M18 4.5a8.4 8.4 0 0 1 0 10.5M8.8 7a4.6 4.6 0 0 0 0 5.6M15.2 7a4.6 4.6 0 0 1 0 5.6" />
      <circle cx="12" cy="9.8" r="1.3" fill="currentColor" />
    </g>
  ),
  phone: (
    <path d="M6.6 2.5 9.4 2l1.8 4.6-2.1 1.7a12.6 12.6 0 0 0 6.6 6.6l1.7-2.1 4.6 1.8-.5 2.8c-.2 1.2-1.2 2.1-2.4 2.1C10.3 19.5 4.5 13.7 4.5 4.9c0-1.2.9-2.2 2.1-2.4z" />
  ),
  megaphone: (
    <path d="M18 3.5 8 8H4.5A1.5 1.5 0 0 0 3 9.5v4A1.5 1.5 0 0 0 4.5 15H6l1.4 5.2c.2.8 1 1.3 1.8 1.3h1.2l-1.6-6.3L18 19.5zM20 8.5v6a3 3 0 0 0 0-6z" />
  ),
  warning: (
    <g>
      <path d="M10.3 2.9a2 2 0 0 1 3.4 0l9.2 16a2 2 0 0 1-1.7 3H2.8a2 2 0 0 1-1.7-3z" fill="currentColor" />
      <path d="M12 8v6.2" stroke="var(--ic-on, #d42a1a)" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="12" cy="17.8" r="1.6" fill="var(--ic-on, #d42a1a)" />
    </g>
  ),
  clock: (
    <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5.2l3.4 2" />
    </g>
  ),
  undo: <path d="M9.5 4 3 10l6.5 6v-4c4.6 0 8 1.2 10.5 5.5C19 11.5 15.5 8 9.5 8z" />,
  shield: (
    <g>
      <path d="M12 1.8 3.5 5v6.2c0 5.2 3.6 9.6 8.5 11 4.9-1.4 8.5-5.8 8.5-11V5z" fill="currentColor" />
      <path d="m7.8 12 3 3 5.4-5.6" fill="none" stroke="var(--ic-on, #0f1b2d)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  ),
  check: <path d="m4.5 12.5 4.8 4.8L19.5 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />,
  info: (
    <g>
      <circle cx="12" cy="12" r="10" fill="currentColor" />
      <path d="M12 10.5v6.5" stroke="var(--ic-on, #0f1b2d)" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="12" cy="7.3" r="1.5" fill="var(--ic-on, #0f1b2d)" />
    </g>
  ),
  cross: <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" />,
  ambulance: (
    <g>
      <path d="M1.5 7.5A1.5 1.5 0 0 1 3 6h11.5v11H3a1.5 1.5 0 0 1-1.5-1.5zM14.5 9h4l3.5 4v4h-7.5z" fill="currentColor" />
      <path d="M8 8.5v6M5 11.5h6" stroke="var(--ic-cross, #e33)" strokeWidth="2.2" />
      <circle cx="6" cy="18" r="2.2" fill="currentColor" stroke="var(--ic-on, #0f1b2d)" strokeWidth="1.4" />
      <circle cx="17.5" cy="18" r="2.2" fill="currentColor" stroke="var(--ic-on, #0f1b2d)" strokeWidth="1.4" />
      <path d="M8 1.5v2.2M4.5 2.7l1.2 1.6M11.5 2.7l-1.2 1.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </g>
  ),
  flame: (
    <g>
      <path d="M12 1.5c.6 3.6 6.8 6.6 6.8 13a6.8 6.8 0 0 1-13.6 0c0-3.4 1.8-5.2 2.8-6.2.2 2 1 3.2 2.2 3.8C9.6 8.4 10.6 5 12 1.5z" fill="currentColor" />
      <path d="M12 21.3a3.4 3.4 0 0 1-3.4-3.5c0-2 1.6-3 2.4-4.3.3 1.3 1 2 1.8 2.3.2-1.2.6-2 1.3-2.6.8 1.4 1.4 2.6 1.4 4.6a3.4 3.4 0 0 1-3.5 3.5z" fill="var(--ic-on, #0f1b2d)" opacity="0.85" />
    </g>
  ),
  drop: <path d="M12 1.8S4.8 10 4.8 15a7.2 7.2 0 0 0 14.4 0C19.2 10 12 1.8 12 1.8z" />,
  house: <path d="M12 2.5 1.5 11.5h3V21h6v-5.5h3V21h6v-9.5h3L18 8.5V4h-2.5v2.4z" />,
  cylinder: (
    <g>
      <path d="M9 1.5h6V4h-6zM8 4.5h8a3.5 3.5 0 0 1 3.5 3.5v11A3.5 3.5 0 0 1 16 22.5H8A3.5 3.5 0 0 1 4.5 19V8A3.5 3.5 0 0 1 8 4.5z" fill="currentColor" />
      <path d="M12 9.5c.4 2 3 3 3 5.6a3 3 0 0 1-6 0c0-1.4.7-2.2 1.2-2.6.1.9.5 1.4 1 1.6-.2-1.5.1-3 .8-4.6z" fill="var(--ic-on, #0f1b2d)" />
    </g>
  ),
  barrier: (
    <g>
      <path d="M2 6h20v6H2z" fill="currentColor" />
      <path d="M5 6 2 9.5M10 6l-6 6M15.5 6l-6 6M21 6l-6 6M22 10.5 20.5 12" stroke="var(--ic-on, #0f1b2d)" strokeWidth="1.6" />
      <path d="M5.5 12 3.5 21.5M18.5 12l2 9.5M4 21.5h3M17 21.5h3.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </g>
  ),
  car: (
    <path d="M6.2 4.5h11.6l2.3 6 1.4.8v7.2h-2.8V21h-3v-2.5H8.3V21h-3v-2.5H2.5v-7.2l1.4-.8zm1.6 2.2-1.6 4.1h11.6l-1.6-4.1zM5.8 15.8a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2zm12.4 0a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2z" fillRule="evenodd" />
  ),
  dots: (
    <g>
      <circle cx="5" cy="12" r="2.3" />
      <circle cx="12" cy="12" r="2.3" />
      <circle cx="19" cy="12" r="2.3" />
    </g>
  ),
  heart: <path d="M12 21.5S2 15.3 2 8.6A5.3 5.3 0 0 1 12 6a5.3 5.3 0 0 1 10 2.6c0 6.7-10 12.9-10 12.9z" />,
  pharmacy: (
    <g>
      <rect x="2" y="2" width="20" height="20" rx="5" fill="currentColor" />
      <path d="M10 6h4v4h4v4h-4v4h-4v-4H6v-4h4z" fill="var(--ic-on, #0f1b2d)" />
    </g>
  ),
  contacts: (
    <path d="M9 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 1.8c-3.9 0-7 2-7 4.7V20h14v-2c0-2.7-3.1-4.7-7-4.7zm7.2-1.6a3.3 3.3 0 1 0-.9-6.4 5.7 5.7 0 0 1 0 5.4c.3.6.6 1 .9 1zm1.6 1.9c1.2.9 2 2.2 2 3.8V20H22v-2c0-1.8-1.7-3.3-4.2-3.9z" />
  ),
  server: (
    <g>
      <rect x="3" y="3" width="18" height="5.2" rx="1.3" />
      <rect x="3" y="9.4" width="18" height="5.2" rx="1.3" />
      <rect x="3" y="15.8" width="18" height="5.2" rx="1.3" />
    </g>
  ),
  lora: (
    <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="2.4" fill="currentColor" />
      <path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.6 4.6a10.5 10.5 0 0 0 0 14.8M19.4 4.6a10.5 10.5 0 0 1 0 14.8" />
    </g>
  ),
  sms: (
    <g>
      <path d="M4 3h16a2 2 0 0 1 2 2v10.5a2 2 0 0 1-2 2H9.5L4.5 22v-4.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" fill="currentColor" />
      <circle cx="7.5" cy="10.2" r="1.4" fill="var(--ic-on, #0f1b2d)" />
      <circle cx="12" cy="10.2" r="1.4" fill="var(--ic-on, #0f1b2d)" />
      <circle cx="16.5" cy="10.2" r="1.4" fill="var(--ic-on, #0f1b2d)" />
    </g>
  ),
  lantern: (
    <g>
      <path d="M9 1.5h6v2H9zM7 4.5h10l1 3H6zM7 8.5h10v10H7zM6 19.5h12V22H6z" fill="currentColor" />
      <circle cx="12" cy="13.5" r="2.5" fill="var(--ic-on, #0f1b2d)" />
    </g>
  ),
  bluetooth: <path d="m7 7 10 10-5 4.5v-19L17 7 7 17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />,
  mobile: (
    <g>
      <rect x="6" y="1.5" width="12" height="21" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M10.5 19h3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </g>
  ),
  building: (
    <path d="M3 21.5V8h5V3h11v18.5h2V23H1v-1.5zm7-15v2h2v-2zm4 0v2h2v-2zM10 10v2h2v-2zm4 0v2h2v-2zM5 11v2h2v-2zm0 4v2h2v-2zm5-1.5v2h2v-2zm4 0v2h2v-2zm-3 4.5v3.5h3V18z" fillRule="evenodd" />
  ),
  bell: <path d="M12 2a6.5 6.5 0 0 0-6.5 6.5v4.8L3.5 17v1.5h17V17l-2-3.7V8.5A6.5 6.5 0 0 0 12 2zm-2.6 18a2.6 2.6 0 0 0 5.2 0z" />,
  battery: (
    <g>
      <rect x="6.5" y="3.5" width="11" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M9.5 1.5h5v2h-5z" fill="currentColor" />
      <rect x="9" y="11" width="6" height="8" rx="1" fill="currentColor" />
    </g>
  ),
  box: (
    <g>
      <path d="M12 1.8 2.5 6.5v11L12 22.2l9.5-4.7v-11z" fill="currentColor" />
      <path d="M2.8 6.6 12 11.2l9.2-4.6M12 11.2v10.6M7 4.2l9.3 4.7" fill="none" stroke="var(--ic-on, #0f1b2d)" strokeWidth="1.6" />
    </g>
  ),
  leaf: <path d="M20.5 3C9 3 3.5 8.6 3.5 15c0 1.8.5 3.4 1.2 4.8L3 21.5 4.4 23l1.8-1.8c1.4.8 3 1.3 4.8 1.3 6.4 0 11.5-5.4 9.5-19.5zM7 19.5c2-4.8 5-8 9.5-10.5-3.6 3-6.3 6.5-8 10.9z" />,
  deny: (
    <g fill="none" stroke="currentColor" strokeWidth="2.2">
      <circle cx="12" cy="12" r="9" />
      <path d="m5.6 5.6 12.8 12.8" />
    </g>
  ),
};

/** `tone`: kolor sensu z tokenów (`.ic-sos`, `.ic-report`…); bez niego `currentColor`. */
export function Icon({ name, size = 24, tone, className, label }: { name: IconName; size?: number; tone?: Tone; className?: string; label?: string }) {
  return (
    <svg
      className={['ic', tone ? `ic-${tone}` : '', className ?? ''].join(' ').trim()}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {P[name]}
    </svg>
  );
}

export type Tone = 'sos' | 'report' | 'map' | 'ok' | 'wait' | 'warn' | 'amber' | 'teal' | 'text';

/** Ikony kategorii jak na makiecie 06 (Zawalenie pomarańczowe, Wyciek gazu jako butla: odstępstwa z INTERFEJS.md). */
export const CATEGORY_ICON: Record<HazardCategory, { name: IconName; tone: Tone }> = {
  fire: { name: 'flame', tone: 'sos' },
  flood: { name: 'drop', tone: 'map' },
  collapse: { name: 'house', tone: 'report' },
  gas: { name: 'cylinder', tone: 'amber' },
  roadblock: { name: 'barrier', tone: 'map' },
  accident: { name: 'car', tone: 'sos' },
};

export const POINT_ICON: Record<PointKind, { name: IconName; tone: Tone }> = {
  water: { name: 'drop', tone: 'map' },
  power: { name: 'bolt', tone: 'amber' },
  shelter: { name: 'house', tone: 'ok' },
  pharmacy: { name: 'pharmacy', tone: 'sos' },
};

/** Ankieta po SOS: kod z `SOS_WHAT` → ikona. */
export const SOS_WHAT_ICON: Record<string, { name: IconName; tone: Tone }> = {
  trapped: { name: 'house', tone: 'report' },
  injury: { name: 'cross', tone: 'sos' },
  illness: { name: 'heart', tone: 'sos' },
  fire: { name: 'flame', tone: 'sos' },
  flood: { name: 'drop', tone: 'map' },
  other: { name: 'dots', tone: 'wait' },
};

export const LINK_ICON: Record<LinkName, { name: IconName; tone: Tone }> = {
  mesh: { name: 'contacts', tone: 'map' },
  node: { name: 'antenna', tone: 'text' },
  lora: { name: 'lora', tone: 'map' },
  sms: { name: 'sms', tone: 'teal' },
  beacon: { name: 'lantern', tone: 'amber' },
};
