// Wykres rozchodzenia zgłoszenia w pokoju (W-37.8): ile procent telefonów ma zgłoszenie świadka
// po t sekundach. Dane z symulatora A1 (`npm run sim`, ten sam kod sesji co telefony).
// Linia = mediana z przebiegów, pasmo = p10–p90. Paleta: 3 pierwsze kolory kategoryczne
// w wersji ciemnej (sprawdzone walidatorem na tle #161a20).
import { useMemo, useState } from 'react';
import wyniki from '../../tools/sim/out/wyniki.json';
import { simSeries, type SimResult } from './model.ts';

const COLORS = ['#338ced', '#e76624', '#00a888'];
const T_MAX = 70;
const W = 640;
const H = 300;
const M = { top: 12, right: 124, bottom: 34, left: 44 };
const iw = W - M.left - M.right;
const ih = H - M.top - M.bottom;
const x = (t: number) => M.left + (t / T_MAX) * iw;
const y = (pct: number) => M.top + ih - (pct / 100) * ih;

function tel(n: number): string {
  return `${n} telefonów`;
}

export function SimChart({ onClose }: { onClose: () => void }) {
  const series = useMemo(() => simSeries((wyniki as { results: SimResult[] }).results, T_MAX), []);
  const [hover, setHover] = useState<number>();
  const runs = series[0]?.runs ?? 0;

  return (
    <section className="sim" aria-label="Symulator rozchodzenia">
      <div className="sim-head">
        <h2>📈 Jak szybko zgłoszenie dociera do wszystkich w pokoju</h2>
        <button className="btn" onClick={onClose}>
          Zamknij
        </button>
      </div>
      <p className="muted">
        Symulacja: wirtualne telefony w jednym pokoju, bez internetu, na tym samym kodzie co aplikacja ({runs} przebiegów na rozmiar).
        Linia: mediana; pasmo: 10–90% przebiegów.
      </p>
      <div className="legend" role="list">
        {series.map((s, i) => (
          <span key={s.phones} role="listitem">
            <i style={{ background: COLORS[i] }} /> {tel(s.phones)}
          </span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="sim-chart"
        role="img"
        aria-label="Procent telefonów ze zgłoszeniem w funkcji czasu"
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const t = Math.round((((e.clientX - r.left) / r.width) * W - M.left) / iw * T_MAX);
          setHover(t >= 0 && t <= T_MAX ? t : undefined);
        }}
        onMouseLeave={() => setHover(undefined)}
      >
        {[0, 25, 50, 75, 100].map((p) => (
          <g key={p}>
            <line x1={M.left} x2={M.left + iw} y1={y(p)} y2={y(p)} className={p === 0 ? 'axis' : 'grid'} />
            <text x={M.left - 8} y={y(p) + 4} textAnchor="end" className="tick">
              {p}%
            </text>
          </g>
        ))}
        {[0, 10, 20, 30, 40, 50, 60, 70].map((t) => (
          <text key={t} x={x(t)} y={M.top + ih + 18} textAnchor="middle" className="tick">
            {t} s
          </text>
        ))}
        {series.map((s, i) => {
          const band = [...s.curve.map((p) => `${x(p.t)},${y(p.p90)}`), ...[...s.curve].reverse().map((p) => `${x(p.t)},${y(p.p10)}`)].join(' ');
          return <polygon key={`b${s.phones}`} points={band} fill={COLORS[i]} opacity={0.14} />;
        })}
        {series.map((s, i) => (
          <polyline
            key={`l${s.phones}`}
            points={s.curve.map((p) => `${x(p.t)},${y(p.median)}`).join(' ')}
            fill="none"
            stroke={COLORS[i]}
            strokeWidth={2}
            strokeLinejoin="round"
          />
        ))}
        {series.map((s, i) => {
          // podpis tam, gdzie mediana dochodzi do 100%
          const t = s.allReachedSec.median;
          return (
            <g key={`d${s.phones}`}>
              <circle cx={x(t)} cy={y(100)} r={4} fill={COLORS[i]} stroke="#161a20" strokeWidth={2} />
              <rect x={M.left + iw + 10} y={y(100) - 4 + i * 18} width={8} height={8} rx={2} fill={COLORS[i]} />
              <text x={M.left + iw + 22} y={y(100) + 4 + i * 18} className="direct">
                {s.phones} tel.: {t} s
              </text>
            </g>
          );
        })}
        {hover !== undefined && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={M.top + ih} className="cross" />
            {series.map((s, i) => {
              const p = s.curve.find((c) => c.t === hover);
              return p && <circle key={s.phones} cx={x(hover)} cy={y(p.median)} r={4} fill={COLORS[i]} stroke="#161a20" strokeWidth={2} />;
            })}
          </g>
        )}
      </svg>
      <div className="sim-tip" aria-live="polite">
        {hover !== undefined
          ? `po ${hover} s: ` +
            series
              .map((s) => {
                const p = s.curve.find((c) => c.t === hover);
                return p ? `${s.phones} tel. ${p.median}% (${p.p10}–${p.p90}%)` : '';
              })
              .join(' · ')
          : 'Najedź na wykres, żeby zobaczyć wartości.'}
      </div>
      <table className="sim-table">
        <thead>
          <tr>
            <th>Telefonów</th>
            <th>Połowa ma zgłoszenie</th>
            <th>Wszyscy (mediana)</th>
            <th>Wszyscy (90% przebiegów)</th>
            <th>Ramek</th>
            <th>Przesłano</th>
            <th>Duplikaty w torbach</th>
          </tr>
        </thead>
        <tbody>
          {series.map((s) => (
            <tr key={s.phones}>
              <td>{s.phones}</td>
              <td>{s.halfReachedSecMedian} s</td>
              <td>{s.allReachedSec.median} s</td>
              <td>{s.allReachedSec.p90} s</td>
              <td>{s.framesMedian}</td>
              <td>{s.kbMedian} KB</td>
              <td>{s.duplicatesInBags ? 'tak' : 'brak'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
