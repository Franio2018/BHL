// Kody po angielsku, etykiety po polsku (CLAUDE.md).
import type { HazardCategory, PointKind, Resource } from '@iskra/core';

export const CATEGORY: Record<HazardCategory, { icon: string; label: string }> = {
  fire: { icon: '🔥', label: 'Pożar' },
  flood: { icon: '🌊', label: 'Zalanie' },
  collapse: { icon: '🏚️', label: 'Zawalenie' },
  gas: { icon: '☣️', label: 'Wyciek gazu' },
  roadblock: { icon: '🚧', label: 'Blokada drogi' },
  accident: { icon: '🚗', label: 'Wypadek' },
};

/** Kolejność kafelków w siatce 2×3 (INTERFEJS.md, pkt 4). */
export const CATEGORY_ORDER: HazardCategory[] = ['fire', 'flood', 'collapse', 'gas', 'roadblock', 'accident'];

export const POINT_KIND: Record<PointKind, { icon: string; label: string }> = {
  water: { icon: '💧', label: 'Woda' },
  power: { icon: '⚡', label: 'Prąd' },
  shelter: { icon: '🏠', label: 'Schronienie' },
  pharmacy: { icon: '💊', label: 'Apteka' },
};

export const RESOURCE: Record<Resource, { label: string; unit: string }> = {
  water: { label: 'Woda', unit: 'l' },
  food: { label: 'Żywność', unit: 'racji' },
  fuel: { label: 'Paliwo', unit: 'l' },
  meds: { label: 'Leki', unit: 'op.' },
  people: { label: 'Osoby', unit: 'os.' },
};

/** Ankieta po SOS, „Co się stało?” (W-49.1). Kod w `SURVEY.what` (≤ 24 znaki), etykieta w UI. */
export const SOS_WHAT = [
  { code: 'trapped', icon: '🧱', label: 'Uwięzieni' },
  { code: 'injury', icon: '🩸', label: 'Uraz, wypadek' },
  { code: 'illness', icon: '❤️', label: 'Nagła choroba' },
  { code: 'fire', icon: '🔥', label: 'Pożar, dym' },
  { code: 'flood', icon: '🌊', label: 'Zalanie' }, // nie „Woda”: myliło się z punktem wody pitnej
  { code: 'other', icon: '❓', label: 'Coś innego' },
] as const;

/**
 * „Ile osób?” (1, 2, 3–5, 6+). `SURVEY.people` to liczba całkowita: przedział kodujemy
 * dolną granicą (PRZEGLAD_SPOJNOSCI.md), „6+” = 6.
 */
export const SOS_PEOPLE = [
  { value: 1, label: '1' },
  { value: 2, label: '2' },
  { value: 3, label: '3–5' },
  { value: 6, label: '6+' },
] as const;

export function hhmm(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** „3 telefony”, „1 telefon”, „5 telefonów”. */
export function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const d = n % 10;
  const t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
}

export function ago(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return 'przed chwilą';
  if (min < 60) return `${min} min temu`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h temu`;
  return `${Math.floor(h / 24)} dni temu`;
}
