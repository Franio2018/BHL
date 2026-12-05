// npm run sim: symulacja dla 10, 30 i 100 telefonów (po 20 przebiegów), wyniki i wykres na slajd.
//   tools/sim/out/wyniki.json   podsumowanie + krzywe (dla dashboardu, A3)
//   tools/sim/out/rozchodzenie.svg   wykres
import { mkdirSync, writeFileSync } from 'node:fs';
import { DEFAULT_PARAMS, curve, simulate, type SimResult } from './sim.ts';

const SIZES = [10, 30, 100];
const RUNS = Number(process.env.SIM_RUNS ?? 20);
const out = new URL('./out/', import.meta.url);
mkdirSync(out, { recursive: true });

const q = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))]!;
};
const median = (xs: number[]) => q(xs, 0.5);

type Summary = {
  phones: number;
  runs: number;
  allReachedSec: { median: number | null; p90: number | null; max: number | null; failed: number };
  halfReachedSecMedian: number;
  framesMedian: number;
  kbMedian: number;
  redundantMedian: number;
  duplicatesInBags: boolean;
  curvePct: { t: number; p10: number; median: number; p90: number }[];
};

const summaries: Summary[] = [];
for (const n of SIZES) {
  const rs: SimResult[] = [];
  for (let seed = 1; seed <= RUNS; seed++) rs.push(await simulate({ params: { phones: n }, seed }));
  const ok = rs.filter((r) => r.allReachedMs !== null).map((r) => r.allReachedMs! / 1000);
  const half = rs.map((r) => {
    const t = [...r.reachedAt].map((x) => x ?? Infinity).sort((a, b) => a - b)[Math.ceil(n / 2) - 1]!;
    return t / 1000;
  });
  const curves = rs.map((r) => curve(r).map((k) => (100 * k) / n));
  const horizonSec = curves[0]!.length - 1;
  const cut = Math.min(horizonSec, 120);
  const curvePct = Array.from({ length: cut + 1 }, (_, t) => {
    const col = curves.map((c) => c[t]!);
    return { t, p10: q(col, 0.1), median: median(col), p90: q(col, 0.9) };
  });
  summaries.push({
    phones: n,
    runs: RUNS,
    allReachedSec: {
      median: ok.length ? Math.round(median(ok)) : null,
      p90: ok.length ? Math.round(q(ok, 0.9)) : null,
      max: ok.length ? Math.round(Math.max(...ok)) : null,
      failed: rs.length - ok.length,
    },
    halfReachedSecMedian: Math.round(median(half)),
    framesMedian: median(rs.map((r) => r.frames)),
    kbMedian: Math.round(median(rs.map((r) => r.bytes)) / 102.4) / 10,
    redundantMedian: median(rs.map((r) => r.redundant)),
    duplicatesInBags: rs.some((r) => r.duplicatesInBags),
    curvePct,
  });
  const s = summaries.at(-1)!;
  console.log(`${n} telefonów: wszyscy w ${s.allReachedSec.median} s (mediana), p90 ${s.allReachedSec.p90} s, połowa w ${s.halfReachedSecMedian} s, ramek ${s.framesMedian}, ${s.kbMedian} KB, nieudane ${s.allReachedSec.failed}/${RUNS}`);
}

writeFileSync(new URL('wyniki.json', out), JSON.stringify({ params: DEFAULT_PARAMS, generatedBy: 'npm run sim', results: summaries }, null, 2) + '\n');
writeFileSync(new URL('rozchodzenie.svg', out), chart(summaries));
console.log('zapisano tools/sim/out/wyniki.json i rozchodzenie.svg');

// ── wykres (SVG na slajd): % telefonów ze zgłoszeniem w czasie, mediana i pasmo p10–p90 ──
function chart(ss: Summary[]): string {
  const W = 960, H = 540;
  const m = { l: 72, r: 190, t: 110, b: 72 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const tMax = 90;
  const x = (t: number) => m.l + (t / tMax) * pw;
  const y = (pct: number) => m.t + ph - (pct / 100) * ph;
  const colors = ['#257de0', '#f47230', '#00b894']; // kategoryczne sloty 1–3 (zwalidowane)
  const ink = '#191919', ink2 = '#666666', grid = '#e7e7e7', axis = '#c2c2c2';
  const font = `font-family="Inter, 'Segoe UI', system-ui, sans-serif"`;
  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" ${font}>`);
  parts.push(`<rect width="${W}" height="${H}" fill="#ffffff"/>`);
  parts.push(`<text x="${m.l}" y="40" font-size="24" font-weight="600" fill="${ink}">Zgłoszenie rozchodzi się po pokoju bez internetu</text>`);
  parts.push(`<text x="${m.l}" y="66" font-size="15" fill="${ink2}">Odsetek telefonów, które mają zgłoszenie świadka (${ss[0]!.runs} przebiegów symulacji protokołu ISKRY)</text>`);
  parts.push(`<text x="${m.l}" y="86" font-size="13" fill="${ink2}">linia = mediana, pasmo = 10.–90. percentyl</text>`);
  for (let p = 0; p <= 100; p += 25) {
    parts.push(`<line x1="${m.l}" x2="${m.l + pw}" y1="${y(p)}" y2="${y(p)}" stroke="${p === 0 ? axis : grid}" stroke-width="1"/>`);
    parts.push(`<text x="${m.l - 10}" y="${y(p) + 5}" font-size="13" fill="${ink2}" text-anchor="end">${p}%</text>`);
  }
  for (let t = 0; t <= tMax; t += 15) {
    parts.push(`<text x="${x(t)}" y="${m.t + ph + 22}" font-size="13" fill="${ink2}" text-anchor="middle">${t} s</text>`);
  }
  parts.push(`<text x="${m.l + pw / 2}" y="${H - 20}" font-size="13" fill="${ink2}" text-anchor="middle">czas od wejścia świadka do pokoju</text>`);
  // cel T-ROOM
  parts.push(`<line x1="${x(60)}" x2="${x(60)}" y1="${m.t}" y2="${m.t + ph}" stroke="${ink2}" stroke-width="1" stroke-dasharray="4 4"/>`);
  parts.push(`<text x="${x(60) + 6}" y="${m.t + ph - 10}" font-size="13" fill="${ink2}">cel T-ROOM: ≤ 60 s</text>`);
  const labels: { y: number; text: string; color: string }[] = [];
  ss.forEach((s, i) => {
    const c = colors[i]!;
    const pts = s.curvePct.filter((d) => d.t <= tMax);
    const band = [...pts.map((d) => `${x(d.t)},${y(d.p90)}`), ...[...pts].reverse().map((d) => `${x(d.t)},${y(d.p10)}`)].join(' ');
    parts.push(`<polygon points="${band}" fill="${c}" fill-opacity="0.14"/>`);
    const line = pts.map((d, k) => `${k ? 'L' : 'M'}${x(d.t).toFixed(1)},${y(d.median).toFixed(1)}`).join('');
    parts.push(`<path d="${line}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>`);
    const all = s.allReachedSec.median;
    labels.push({ y: y(100), text: `${s.phones} telefonów: ${all === null ? '—' : `${all} s`}`, color: c });
  });
  // podpisy bezpośrednie przy prawej krawędzi (wszystkie linie kończą na 100%), rozsunięte w pionie
  labels.forEach((l, i) => {
    const ly = m.t + 6 + i * 26;
    parts.push(`<line x1="${m.l + pw + 12}" x2="${m.l + pw + 28}" y1="${ly - 4}" y2="${ly - 4}" stroke="${l.color}" stroke-width="2"/>`);
    parts.push(`<text x="${m.l + pw + 34}" y="${ly}" font-size="13" fill="${ink}">${l.text}</text>`);
  });
  parts.push(`<text x="${m.l + pw + 12}" y="${m.t + 6 + labels.length * 26}" font-size="12" fill="${ink2}">czas do 100% (mediana)</text>`);
  parts.push(`<text x="${m.l}" y="${H - 2}" font-size="11" fill="${ink2}">Parametry: ≤ 4 połączenia, czuwanie 10 s szukania co 60 s, łączenie 2–8 s, 10% nieudanych; do potwierdzenia pomiarem (S-2, T-ROOM).</text>`);
  parts.push('</svg>');
  return parts.join('\n') + '\n';
}
