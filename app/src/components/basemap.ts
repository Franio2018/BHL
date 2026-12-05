// Podkład mapy offline (W-12.6): kafelki wektorowe OpenStreetMap obszaru demo w zasobach APK
// (app/public/map, z tools/map/fetch-tiles.mjs), rysowane przez protomaps-leaflet. Bez internetu.
import L from 'leaflet';
import { leafletLayer } from 'protomaps-leaflet';
import meta from '../../public/map/meta.json';

const b = meta.bbox;
/** Obszar, dla którego mamy kafelki. */
export const MAP_BOUNDS = L.latLngBounds([b.south, b.west], [b.north, b.east]);

export function addOfflineBasemap(m: L.Map): void {
  leafletLayer({
    url: 'map/{z}/{x}/{y}.mvt',
    flavor: 'dark',
    lang: 'pl',
    maxDataZoom: meta.maxDataZoom,
    bounds: MAP_BOUNDS, // poza obszarem nie prosimy o kafelki, których nie ma
  }).addTo(m);
  L.control.attribution({ prefix: false }).addTo(m); // podpis „© OpenStreetMap, Protomaps” daje warstwa
}
