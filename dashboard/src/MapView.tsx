// Mapa sytuacji (W-37.1). Bez podkładu z internetu: ciemne tło z siatką i skalą (INTERFEJS.md, pkt 5).
// Okrąg niepewności = radius(pos, teraz) (LOGIKA.md, pkt 2).
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { addOfflineBasemap, MAP_BOUNDS } from './basemap.ts';
import { radius, type PointState, type Pos } from '@iskra/core';
import { forecastText, stockLine, type UrgentItem } from './model.ts';

const FORECAST_COLOR = { red: '#ff3b4f', yellow: '#f0b429', green: '#2ea043' } as const;
const LABEL_COLOR = { verified: '#2ea043', uncertain: '#f0b429', false_alarm: '#8b949e' } as const;
// Tooltip Leafleta to HTML, a nazwy (ekipy, punkty) pochodzą ze zdarzeń.
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Najmniejsze powiększenie, przy którym widok jest cały w granicy (bez pustego tła wokół mapy). */
function fillZoom(m: L.Map): void {
  const b = m.options.maxBounds;
  if (b) m.setMinZoom(m.getBoundsZoom(b as L.LatLngBounds, true));
}

const ll = (p: Pick<Pos, 'lat' | 'lon'>): L.LatLngExpression => [p.lat / 1e6, p.lon / 1e6];

export function MapView({ items, points, selected, onSelect, now }: { items: UrgentItem[]; points: PointState[]; selected?: string; onSelect: (id: string) => void; now: number }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const fitted = useRef(false);

  useEffect(() => {
    const m = L.map(el.current!, { zoomControl: true, attributionControl: false }).setView([52.2165, 20.988], 15);
    addOfflineBasemap(m);
    m.on('resize', () => fillZoom(m));
    L.control.scale({ imperial: false }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const g = layer.current;
    const m = map.current;
    if (!g || !m) return;
    g.clearLayers();
    const all: L.LatLngExpression[] = [];

    for (const p of points) {
      all.push(ll(p.pos));
      const off = p.status !== 'open';
      const fill = off ? '#484f58' : p.forecast ? FORECAST_COLOR[p.forecast.color] : '#1f6feb';
      L.circleMarker(ll(p.pos), { radius: 8, color: off ? '#8b949e' : '#58a6ff', weight: 2, fillColor: fill, fillOpacity: 0.9 })
        .bindTooltip([p.name, forecastText(p), stockLine(p)].filter(Boolean).map((s) => esc(s!)).join('<br>'))
        .addTo(g);
    }

    for (const it of items) {
      if (!it.pos) continue;
      all.push(ll(it.pos));
      const color = it.kind === 'sos' ? '#ff3b4f' : LABEL_COLOR[it.incident!.label];
      const r = radius(it.pos, now);
      L.circle(ll(it.pos), { radius: r, color, weight: 1, opacity: 0.6, fillOpacity: 0.08, interactive: false }).addTo(g);
      L.circleMarker(ll(it.pos), {
        radius: it.kind === 'sos' ? 11 : 9,
        color: it.id === selected ? '#ffffff' : color,
        weight: it.id === selected ? 4 : 2,
        fillColor: color,
        fillOpacity: 0.9,
      })
        .bindTooltip(
          [`<strong>${esc(it.title)}</strong>`, ...it.details.map(esc), ...(it.assigned ? [`🚑 ${esc(it.assigned.teamName)}`] : [])].join('<br>'),
        )
        .on('click', () => onSelect(it.id))
        .addTo(g);
    }

    // Granica przesuwania i oddalania: obszar kafelków (meta.json), rozszerzony o zgłoszenia spoza
    // niego (np. SOS z LoRa), żeby żadne nie było poza zasięgiem, a mapa nie odjeżdżała w pustkę.
    const limit = L.latLngBounds(MAP_BOUNDS.getSouthWest(), MAP_BOUNDS.getNorthEast());
    for (const p of all) limit.extend(p);
    m.setMaxBounds(limit);
    fillZoom(m);

    if (!fitted.current && all.length) {
      m.fitBounds(L.latLngBounds(all), { padding: [40, 40], maxZoom: 16 });
      fitted.current = true;
    }
  }, [items, points, selected, now, onSelect]);

  useEffect(() => {
    const it = items.find((x) => x.id === selected);
    if (it?.pos && map.current) map.current.panTo(ll(it.pos));
  }, [selected]);

  return <div ref={el} className="map" />;
}
