// Punkt z nazwą, typem, stanem zapasów, prognozą i wiekiem danych (W-12.1, W-12.4, W-51.1).
import type { PointState } from '@iskra/core';
import { POINT_KIND, RESOURCE } from '../labels.ts';
import { forecastText, pointAge } from '../mapview.ts';

export const POINT_STATUS_LABEL = { open: 'otwarty', full: 'pełny', closed: 'zamknięty' } as const;

export function stockLine(p: PointState): string {
  const parts: string[] = [];
  for (const k of ['water', 'food', 'fuel', 'meds'] as const) if (p.stock[k] > 0) parts.push(`${RESOURCE[k].label.toLowerCase()} ${p.stock[k]} ${RESOURCE[k].unit}`);
  return parts.join(' · ') || 'brak zapasów';
}

export function PointCard({ p, now }: { p: PointState; now: number }) {
  const fc = forecastText(p);
  const age = pointAge(p, now);
  return (
    <div className={`card point-card ${p.forecast ? `fc-border-${p.forecast.color}` : ''}`}>
      <div className="row">
        <strong>
          {POINT_KIND[p.kind].icon} {p.name}
        </strong>
        <span className={`tag status-${p.status}`}>{POINT_STATUS_LABEL[p.status]}</span>
      </div>
      <div>{stockLine(p)}</div>
      {fc && <div className={`forecast fc-${p.forecast!.color}`}>{fc}</div>}
      {(p.capacity > 0 || p.people > 0) && (
        <div className="muted">
          osoby: {p.people}
          {p.capacity > 0 ? ` / ${p.capacity}` : ''}
        </div>
      )}
      <div className={age.stale ? 'stale' : 'muted'}>{age.stale ? `⚠️ ${age.text}` : age.text}</div>
    </div>
  );
}
