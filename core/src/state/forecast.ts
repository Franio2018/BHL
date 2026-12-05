// Prognoza przetrwania punktu (LOGIKA.md, pkt 6; W-33.1). Godziny całkowite, w dół.
import type { Stock } from './points.ts';

export type ForecastResource = 'water' | 'food' | 'fuel';
export type ForecastColor = 'red' | 'yellow' | 'green';
export type Forecast = { hours: number; resource: ForecastResource; color: ForecastColor };

/** Zużycie: woda 3 l / os. / dobę, żywność 1 racja / os. / dobę, paliwo 2 l / h przy agregacie (24/7). */
export type Norms = { waterPerPersonDay: number; foodPerPersonDay: number; fuelPerHour: number };
export const DEFAULT_NORMS: Norms = { waterPerPersonDay: 3, foodPerPersonDay: 1, fuelPerHour: 2 };

export const RED_BELOW_H = 12;
export const YELLOW_BELOW_H = 24;

export function forecastColor(hours: number): ForecastColor {
  return hours < RED_BELOW_H ? 'red' : hours < YELLOW_BELOW_H ? 'yellow' : 'green';
}

/** Godziny na zasób; zasobu, którego nikt nie zużywa, nie ma w wyniku (leki zawsze bez prognozy). */
export function hoursByResource(p: { people: number; generator: boolean; stock: Stock }, n: Norms = DEFAULT_NORMS): Partial<Record<ForecastResource, number>> {
  const out: Partial<Record<ForecastResource, number>> = {};
  if (p.people > 0) {
    out.water = Math.floor((p.stock.water * 24) / (p.people * n.waterPerPersonDay));
    out.food = Math.floor((p.stock.food * 24) / (p.people * n.foodPerPersonDay));
  }
  if (p.generator) out.fuel = Math.floor(p.stock.fuel / n.fuelPerHour);
  return out;
}

/**
 * Prognoza punktu = minimum z zasobów, z nazwą zasobu. `undefined`, gdy nic się nie zużywa
 * (brak osób i agregatu): wtedy nie ma czego odliczać.
 */
export function forecast(p: { people: number; generator: boolean; stock: Stock }, n: Norms = DEFAULT_NORMS): Forecast | undefined {
  let best: Forecast | undefined;
  for (const [resource, hours] of Object.entries(hoursByResource(p, n)) as [ForecastResource, number][]) {
    if (!best || hours < best.hours) best = { hours, resource, color: forecastColor(hours) };
  }
  return best;
}
