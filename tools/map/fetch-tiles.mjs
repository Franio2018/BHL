// Jednorazowo (z internetem): wycina z kompilacji Protomaps (dane OpenStreetMap, ODbL) kafelki
// wektorowe obszaru demo i zapisuje je jako {z}/{x}/{y}.mvt do aplikacji i dashboardu.
// Mapa działa potem bez internetu, jak pobrana mapa w Organic Maps (W-12.6).
//   node tools/map/fetch-tiles.mjs [kompilacja=20261203]
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { PMTiles } from 'pmtiles';

const BUILD = process.argv[2] ?? '20261203';
const URL_ = `https://build.protomaps.com/${BUILD}.pmtiles`;
// Ochota, Pole Mokotowskie i Śródmieście z zapasem ~2 km z każdej strony (Wola, Mokotów, Powiśle)
export const BBOX = { south: 52.177, west: 20.925, north: 52.263, east: 21.085 };
const MINZ = 10;
const MAXZ = 14; // dalej protomaps-leaflet powiększa dane z z14 (z15 to ponad połowa rozmiaru)
const OUT = ['app/public/map']; // dashboard kopiuje je przy budowaniu (dashboard/vite.config.ts)

const lon2x = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};

const p = new PMTiles(URL_);
const h = await p.getHeader();
console.log(`źródło ${URL_}: z${h.minZoom}–${h.maxZoom}`);
for (const d of OUT) rmSync(d, { recursive: true, force: true });
let n = 0;
let bytes = 0;
for (let z = MINZ; z <= MAXZ; z++) {
  const [x0, x1] = [lon2x(BBOX.west, z), lon2x(BBOX.east, z)];
  const [y0, y1] = [lat2y(BBOX.north, z), lat2y(BBOX.south, z)];
  for (let x = x0; x <= x1; x++)
    for (let y = y0; y <= y1; y++) {
      const t = await p.getZxy(z, x, y);
      if (!t) continue;
      const data = new Uint8Array(t.data);
      for (const d of OUT) {
        mkdirSync(`${d}/${z}/${x}`, { recursive: true });
        writeFileSync(`${d}/${z}/${x}/${y}.mvt`, data);
      }
      n++;
      bytes += data.length;
    }
  console.log(`z${z}: ${n} kafelków, ${(bytes / 1e6).toFixed(1)} MB`);
}
const meta = { source: `Protomaps ${BUILD}`, attribution: '© OpenStreetMap', bbox: BBOX, minZoom: MINZ, maxDataZoom: MAXZ, tiles: n };
for (const d of OUT) writeFileSync(`${d}/meta.json`, JSON.stringify(meta, null, 2) + '\n');
console.log(JSON.stringify(meta));
