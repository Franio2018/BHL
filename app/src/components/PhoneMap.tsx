// Mapa na telefonie (INTERFEJS.md, pkt 5): Leaflet z zasobów APK, bez podkładu z internetu
// (ciemne tło z siatką i skalą). Punkty w kolorze prognozy (W-12.4) i incydenty z okręgiem
// niepewnej pozycji, który rośnie z wiekiem fixu (W-12.5).
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { addOfflineBasemap, fillZoom, limitToArea, MAP_BOUNDS } from './basemap.ts';
import type { Fix } from '../api/mesh.ts';
import type { PointState, Pos } from '@iskra/core';
import { CATEGORY, POINT_KIND } from '../labels.ts';
import { forecastText, uncertainty } from '../mapview.ts';
import type { PhoneIncident } from '../situation.ts';

const ll = (p: Pick<Pos, 'lat' | 'lon'>): L.LatLngExpression => [p.lat / 1e6, p.lon / 1e6];
const LABEL_COLOR = { verified: '#2ea043', uncertain: '#f0b429', false_alarm: '#8b949e' } as const;
/** Okrąg większy niż to (np. SOS sprzed kilku godzin) nie zasłania całej dzielnicy. */
const MAX_CIRCLE_M = 5_000;
/** Moja pozycja starsza niż tyle jest szara. */
const ME_FRESH_MS = 5 * 60_000;

export function PhoneMap({ points, incidents, now, onPoint, me }: { points: PointState[]; incidents: PhoneIncident[]; now: number; onPoint?: (id: string) => void; me?: Fix }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  /** Ile obiektów z pozycją było przy ostatnim dopasowaniu widoku. */
  const fittedCount = useRef(0);
  /** Użytkownik sam przesunął albo przybliżył mapę: nie ruszamy widoku. */
  const userMoved = useRef(false);

  useEffect(() => {
    const m = L.map(el.current!, { attributionControl: false, zoomControl: true }).setView([52.2165, 20.988], 14);
    addOfflineBasemap(m);
    m.on('resize', () => fillZoom(m));
    L.control.scale({ imperial: false }).addTo(m);
    // tylko gesty użytkownika (fitBounds nie ma `originalEvent`)
    m.on('dragstart', () => (userMoved.current = true));
    m.on('zoomstart', (e: L.LeafletEvent & { originalEvent?: Event }) => {
      if (e.originalEvent) userMoved.current = true;
    });
    el.current!.querySelector('.leaflet-control-zoom')?.addEventListener('click', () => (userMoved.current = true));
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
      const fc = p.forecast ? ` fc-${p.forecast.color}` : '';
      const off = p.status === 'closed' ? ' pin-off' : '';
      L.marker(ll(p.pos), {
        icon: L.divIcon({ className: `pin${fc}${off}`, html: `<span>${POINT_KIND[p.kind].icon}</span>`, iconSize: [40, 40], iconAnchor: [20, 20] }),
        keyboard: false,
      })
        .bindTooltip([p.name, forecastText(p)].filter(Boolean).join('<br>'))
        .on('click', () => onPoint?.(p.id))
        .addTo(g);
    }
    for (const i of incidents) {
      if (!i.pos) continue;
      all.push(ll(i.pos));
      const color = LABEL_COLOR[i.label];
      const u = uncertainty(i.pos, now);
      L.circle(ll(i.pos), { radius: Math.min(u.meters, MAX_CIRCLE_M), color, weight: 1, fillColor: color, fillOpacity: 0.12, interactive: false }).addTo(g);
      L.circleMarker(ll(i.pos), { radius: 10, color, weight: 3, fillOpacity: 0.7, fillColor: color })
        .bindTooltip([`${CATEGORY[i.category].icon} ${CATEGORY[i.category].label}`, `±${Math.round(u.meters)} m`, u.lastSeen].filter(Boolean).join('<br>'))
        .addTo(g);
    }
    // Ja: niebieska kropka z okręgiem dokładności GPS; szara, gdy pozycja ma ponad 5 min.
    if (me) {
      const here: L.LatLngExpression = [me.lat, me.lon];
      const fresh = now - me.ts < ME_FRESH_MS;
      const color = fresh ? '#3b9bff' : '#8a94a6';
      L.circle(here, { radius: Math.min(me.accuracy, MAX_CIRCLE_M), color, weight: 1, fillColor: color, fillOpacity: 0.15, interactive: false }).addTo(g);
      L.circleMarker(here, { radius: 8, color: '#ffffff', weight: 3, fillColor: color, fillOpacity: 1 })
        .bindTooltip(`Ty · ±${Math.round(me.accuracy)} m${fresh ? '' : ` · ${Math.round((now - me.ts) / 60_000)} min temu`}`)
        .addTo(g);
      // do dopasowania widoku tylko w obszarze mapy, inaczej widok uciekłby w puste pole
      if (MAP_BOUNDS.contains(here)) all.push(here);
    }
    limitToArea(m, all);
    // Dopasuj widok przy pierwszych danych i wtedy, gdy doszły obiekty poza widokiem (np. zgłoszenia
    // z migawki po punktach), chyba że użytkownik sam przesunął mapę (test S24 + A3, 5.12).
    const bounds = all.length ? L.latLngBounds(all) : undefined;
    const grew = all.length > fittedCount.current;
    if (bounds && grew && !userMoved.current && (fittedCount.current === 0 || !m.getBounds().contains(bounds))) {
      m.fitBounds(bounds, { padding: [30, 30], maxZoom: 16 });
    }
    if (grew) fittedCount.current = all.length;
  }, [points, incidents, now, onPoint, me]);

  return <div ref={el} className="phone-map" />;
}
