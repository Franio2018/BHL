// Mapa na telefonie (INTERFEJS.md, pkt 5): Leaflet z zasobów APK, bez podkładu z internetu
// (ciemne tło z siatką i skalą). Punkty z danych startowych i incydenty z torby.
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { PointState, Pos } from '@iskra/core';
import { POINT_KIND } from '../labels.ts';
import type { PhoneIncident } from '../situation.ts';

const ll = (p: Pick<Pos, 'lat' | 'lon'>): L.LatLngExpression => [p.lat / 1e6, p.lon / 1e6];
const LABEL_COLOR = { verified: '#2ea043', uncertain: '#f0b429', false_alarm: '#8b949e' } as const;

export function PhoneMap({ points, incidents, onPoint }: { points: PointState[]; incidents: PhoneIncident[]; onPoint?: (id: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const fitted = useRef(false);

  useEffect(() => {
    const m = L.map(el.current!, { attributionControl: false, zoomControl: true }).setView([52.2165, 20.988], 14);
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
      L.marker(ll(p.pos), {
        icon: L.divIcon({ className: 'pin', html: `<span>${POINT_KIND[p.kind].icon}</span>`, iconSize: [40, 40], iconAnchor: [20, 20] }),
        keyboard: false,
      })
        .bindTooltip(p.name)
        .on('click', () => onPoint?.(p.id))
        .addTo(g);
    }
    for (const i of incidents) {
      if (!i.pos) continue;
      all.push(ll(i.pos));
      L.circleMarker(ll(i.pos), { radius: 10, color: LABEL_COLOR[i.label], weight: 3, fillOpacity: 0.7, fillColor: LABEL_COLOR[i.label] }).addTo(g);
    }
    if (!fitted.current && all.length) {
      m.fitBounds(L.latLngBounds(all), { padding: [30, 30], maxZoom: 16 });
      fitted.current = true;
    }
  }, [points, incidents, onPoint]);

  return <div ref={el} className="phone-map" />;
}
