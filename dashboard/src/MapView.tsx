// Mapa sytuacji (W-37.1): podkład offline (basemap.ts), znaczniki z emotkami jak na telefonie.
// Okrąg niepewności = radius(pos, teraz) (LOGIKA.md, pkt 2).
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { addOfflineBasemap, MAP_BOUNDS } from './basemap.ts';
import { radius, type PointState, type Pos } from '@iskra/core';
import { CATEGORY, forecastText, POINT_KIND, stockLine, type UrgentItem } from './model.ts';

const LABEL_COLOR = { verified: '#2ea043', uncertain: '#f0b429', false_alarm: '#8b949e' } as const;
// Tooltip Leafleta to HTML, a nazwy (ekipy, punkty) pochodzą ze zdarzeń.
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Najmniejsze powiększenie, przy którym widok jest cały w granicy (bez pustego tła wokół mapy). */
function fillZoom(m: L.Map): void {
  const b = m.options.maxBounds;
  if (b) m.setMinZoom(m.getBoundsZoom(b as L.LatLngBounds, true));
}

const ll = (p: Pick<Pos, 'lat' | 'lon'>): L.LatLngExpression => [p.lat / 1e6, p.lon / 1e6];

/** Okrągły znacznik z emotką; kolor obwódki z klasy (styles.css, `.mk`). */
function pin(icon: string, cls: string, size: number): L.DivIcon {
  return L.divIcon({ className: `mk ${cls}`, html: `<span>${icon}</span>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
}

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
      const fc = p.status !== 'open' ? 'mk-off' : p.forecast ? `mk-fc-${p.forecast.color}` : '';
      L.marker(ll(p.pos), { icon: pin(POINT_KIND[p.kind].icon, `mk-point ${fc} ${p.id === selected ? 'mk-sel' : ''}`, 36), keyboard: false })
        .bindTooltip([p.name, forecastText(p), stockLine(p)].filter(Boolean).map((s) => esc(s!)).join('<br>'))
        .on('click', () => onSelect(p.id))
        .addTo(g);
    }

    for (const it of items) {
      if (!it.pos) continue;
      all.push(ll(it.pos));
      const color = it.kind === 'sos' ? '#ff3b4f' : LABEL_COLOR[it.incident!.label];
      L.circle(ll(it.pos), { radius: radius(it.pos, now), color, weight: 1, opacity: 0.6, fillOpacity: 0.08, interactive: false }).addTo(g);
      const icon = it.kind === 'sos' ? '🆘' : CATEGORY[it.incident!.category].icon;
      const cls = it.kind === 'sos' ? 'mk-sos' : `mk-${it.incident!.label}`;
      L.marker(ll(it.pos), {
        icon: pin(icon, `${cls} ${it.assigned ? 'mk-assigned' : ''} ${it.id === selected ? 'mk-sel' : ''}`, it.kind === 'sos' ? 44 : 38),
        keyboard: false,
        zIndexOffset: it.kind === 'sos' ? 1000 : 500, // SOS nad incydentami, incydenty nad punktami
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
    const pos = items.find((x) => x.id === selected)?.pos ?? points.find((p) => p.id === selected)?.pos;
    if (pos && map.current) map.current.panTo(ll(pos));
  }, [selected]);

  return <div ref={el} className="map" />;
}
