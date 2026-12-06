// Punkt z nazwą, typem, stanem zapasów, prognozą i wiekiem danych (W-12.1, W-12.4, W-51.1).
import type { PointState } from '@iskra/core';
import { RESOURCE } from '../labels.ts';
import { forecastText, pointAge } from '../mapview.ts';
import { Icon, POINT_ICON } from './icons.tsx';

export const POINT_STATUS_LABEL = { open: 'otwarty', full: 'pełny', closed: 'zamknięty' } as const;

export function stockLine(p: PointState): string {
  const parts: string[] = [];
  for (const k of ['water', 'food', 'fuel', 'meds'] as const) if (p.stock[k] > 0) parts.push(`${RESOURCE[k].label.toLowerCase()} ${p.stock[k]} ${RESOURCE[k].unit}`);
  return parts.join(' · ') || 'brak zapasów';
}

/** Wiersz punktu (makieta 08): ikona typu, nazwa ze stanem, zapasy, prognoza, osoby i wiek danych. */
/** `distance`: „350 m” od mojej pozycji (lista „W pobliżu”). */
export function PointCard({ p, now, asRow = false, distance }: { p: PointState; now: number; asRow?: boolean; distance?: string }) {
  const fc = forecastText(p);
  const age = pointAge(p, now);
  return (
    <div className={`${asRow ? 'row-item tall-row' : 'card'} point-card ${p.forecast ? `fc-border-${p.forecast.color}` : ''}`}>
      <Icon name={POINT_ICON[p.kind].name} tone={POINT_ICON[p.kind].tone} size={36} />
      <div className="row-main">
        <div className="row-title">
          <strong>{p.name}</strong>
          <span className={`tag status-${p.status}`}>{POINT_STATUS_LABEL[p.status]}</span>
        </div>
        {distance && <div className="distance">{distance} od ciebie</div>}
        <div className="sub">{stockLine(p)}</div>
        {fc && <div className={`forecast fc-${p.forecast!.color}`}>{fc}</div>}
        {(p.capacity > 0 || p.people > 0) && (
          <div className="sub">
            osoby: {p.people}
            {p.capacity > 0 ? ` / ${p.capacity}` : ''}
          </div>
        )}
        <div className={age.stale ? 'stale' : 'sub'}>{age.stale ? `⚠️ ${age.text}` : age.text}</div>
      </div>
    </div>
  );
}
