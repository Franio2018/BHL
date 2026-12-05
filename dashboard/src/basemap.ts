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
  L.control.attribution({ prefix: false }).addTo(m); // podpis „© OpenStreetMap, Protomaps” daje warstwa
}
