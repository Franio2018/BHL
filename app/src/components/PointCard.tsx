// Punkt z nazwą, typem i stanem zapasów (W-12.1).
import type { PointState } from '@iskra/core';
import { POINT_KIND, RESOURCE } from '../labels.ts';

const STATUS = { open: 'otwarty', full: 'pełny', closed: 'zamknięty' } as const;

export function stockLine(p: PointState): string {
  const parts: string[] = [];
  for (const k of ['water', 'food', 'fuel', 'meds'] as const) if (p.stock[k] > 0) parts.push(`${RESOURCE[k].label.toLowerCase()} ${p.stock[k]} ${RESOURCE[k].unit}`);
  return parts.join(' · ') || 'brak zapasów';
}

export function PointCard({ p }: { p: PointState }) {
  return (
    <div className="card">
      <div className="row">
        <strong>
          {POINT_KIND[p.kind].icon} {p.name}
        </strong>
        <span className={`tag status-${p.status}`}>{STATUS[p.status]}</span>
      </div>
      <div>{stockLine(p)}</div>
      {(p.capacity > 0 || p.people > 0) && (
        <div className="muted">
          osoby: {p.people}
          {p.capacity > 0 ? ` / ${p.capacity}` : ''}
        </div>
      )}
    </div>
  );
}
