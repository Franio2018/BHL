// Podkład mapy offline (W-12.6): kafelki wektorowe OpenStreetMap obszaru demo w zasobach APK
// (app/public/map, z tools/map/fetch-tiles.mjs), rysowane przez protomaps-leaflet. Bez internetu.
import L from 'leaflet';
import { leafletLayer } from 'protomaps-leaflet';
import meta from '../../public/map/meta.json';

const b = meta.bbox;
/** Obszar, dla którego mamy kafelki. */
export const MAP_BOUNDS = L.latLngBounds([b.south, b.west], [b.north, b.east]);

/**
 * Ostrość płócien kafelków. Słaby telefon (≤ 2 GB RAM, np. Galaxy A3 z Androidem 7): ×1, bo przy ×2
 * WebView gubił warstwy po przybliżeniu (puste kafelki, znikające +/−). Lepszy (np. S24): ostro, do ×2.
 */
function tileDpr(): number {
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (mem !== undefined && mem <= 2) return 1;
  return Math.min(window.devicePixelRatio || 1, 2);
}

export function addOfflineBasemap(m: L.Map): void {
  leafletLayer({
    url: 'map/{z}/{x}/{y}.mvt',
    flavor: 'dark',
    lang: 'pl',
    maxDataZoom: meta.maxDataZoom,
    bounds: MAP_BOUNDS, // poza obszarem nie prosimy o kafelki, których nie ma
    devicePixelRatio: tileDpr(),
  }).addTo(m);
  // podpis „Protomaps © OpenStreetMap” (wymóg ODbL) daje warstwa; ciemny i mały, żeby nie zasłaniał mapy
  const el = L.control.attribution({ prefix: false }).addTo(m).getContainer();
  if (el) el.style.cssText += ';background:rgba(0,0,0,.55);color:#9aa4b2;font-size:10px;line-height:14px;';
}

/**
 * Granica przesuwania i oddalania: obszar kafelków, rozszerzony o podane pozycje (zgłoszenia spoza
 * obszaru), żeby żadne nie było poza zasięgiem, a mapa nie odjeżdżała w puste tło.
 */
export function limitToArea(m: L.Map, extra: readonly L.LatLngExpression[]): void {
  const limit = L.latLngBounds(MAP_BOUNDS.getSouthWest(), MAP_BOUNDS.getNorthEast());
  for (const p of extra) limit.extend(p);
  m.setMaxBounds(limit);
  fillZoom(m);
}

/** Najmniejsze powiększenie, przy którym widok jest cały w granicy. Wołać też po zmianie rozmiaru. */
export function fillZoom(m: L.Map): void {
  const b = m.options.maxBounds;
  const s = m.getSize();
  if (b && s.x > 0 && s.y > 0) m.setMinZoom(m.getBoundsZoom(b as L.LatLngBounds, true));
}

// linki w podpisie: ciemny motyw zamiast domyślnego niebieskiego na białym
const css = document.createElement('style');
css.textContent = '.leaflet-control-attribution a{color:#9aa4b2}';
document.head.appendChild(css);
