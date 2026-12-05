// Podkład mapy offline (W-12.6): te same kafelki OpenStreetMap co w telefonie (app/public/map),
// kopiowane do dashboard/dist/map przy budowaniu (vite.config.ts). Bez internetu.
import L from 'leaflet';
import { leafletLayer } from 'protomaps-leaflet';
import meta from '../../app/public/map/meta.json';

const b = meta.bbox;
export const MAP_BOUNDS = L.latLngBounds([b.south, b.west], [b.north, b.east]);

export function addOfflineBasemap(m: L.Map): void {
  leafletLayer({
    url: 'map/{z}/{x}/{y}.mvt',
    flavor: 'dark',
    lang: 'pl',
    maxDataZoom: meta.maxDataZoom,
    bounds: MAP_BOUNDS,
  }).addTo(m);
  // podpis „Protomaps © OpenStreetMap” (wymóg ODbL) daje warstwa; ciemny i mały, żeby nie zasłaniał mapy
  const el = L.control.attribution({ prefix: false }).addTo(m).getContainer();
  if (el) el.style.cssText += ';background:rgba(0,0,0,.55);color:#9aa4b2;font-size:10px;line-height:14px;';
}

const css = document.createElement('style');
css.textContent = '.leaflet-control-attribution a{color:#9aa4b2}';
document.head.appendChild(css);
