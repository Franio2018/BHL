// Przycisk „przytrzymaj N s” z pierścieniem postępu (W-05.1). Puszczenie przed czasem nic nie robi.
// Wygląd jak na makiecie 01: czerwona tarcza z poświatą; pierścień postępu wokół tarczy to nie ozdoba.
// Dotyk przyjmuje tylko tarcza: podpis i poświata obok niej nie blokują przewijania palcem.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon } from './icons.tsx';

export const SOS_HOLD_MS = 2_000;
/** Tarcza nie większa niż na makiecie; mniejsza na niskich ekranach (Galaxy A3: ~360×616 dp). */
const DISC_MAX = 300;
const DISC_MIN = 120;
/** Miejsce na pierścień (14 px) i poświatę wokół tarczy. */
const DISC_PAD = 36;
/** Poniżej tej średnicy podpis w tarczy (≥ 16 px) się nie mieści, np. „POTRZEBUJĘ”, gdy karta sieci ma 3 linie na A3. */
const DISC_LABEL_MIN = 150;

/**
 * `children`: treść tarczy; `sub`: podpis pod tarczą (np. „dla ciebie lub osoby obok”).
 * Tarcza dopasowuje się do miejsca, które zostawi jej rodzic (`.hold-area` rośnie w kolumnie flex).
 */
export function HoldButton({ ms = SOS_HOLD_MS, onHold, className, children, sub }: { ms?: number; onHold: () => void; className?: string; children: ReactNode; sub?: ReactNode }) {
  const [progress, setProgress] = useState(0);
  const start = useRef<number | null>(null);
  const raf = useRef<number>(0);
  const done = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const [disc, setDisc] = useState<number>();

  const stop = () => {
    start.current = null;
    cancelAnimationFrame(raf.current);
    setProgress(0);
  };

  const tick = () => {
    if (start.current === null) return;
    const p = Math.min(1, (performance.now() - start.current) / ms);
    setProgress(p);
    if (p >= 1) {
      start.current = null;
      if (!done.current) {
        done.current = true;
        onHold();
      }
      return;
    }
    raf.current = requestAnimationFrame(tick);
  };

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  // Rozmiar tarczy z miejsca w `.hold-fit` (ResizeObserver działa w WebView od Chrome 64).
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      const size = Math.min(el.clientWidth, el.clientHeight) - DISC_PAD;
      setDisc(Math.round(Math.max(DISC_MIN, Math.min(DISC_MAX, size))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div className={`${className ?? ''} hold-area`}>
      <div className={`hold-fit${disc && disc < DISC_LABEL_MIN ? ' small' : ''}`} ref={box} style={disc ? ({ '--disc': `${disc}px` } as CSSProperties) : undefined}>
        <button
          className="hold hold-disc"
          onPointerDown={(e) => {
            try {
              e.currentTarget.setPointerCapture?.(e.pointerId);
            } catch {
              /* bez przechwycenia też działa */
            }
            done.current = false;
            start.current = performance.now();
            raf.current = requestAnimationFrame(tick);
          }}
          onPointerUp={stop}
          onPointerCancel={stop}
          onContextMenu={(e) => e.preventDefault()}
          aria-label="Przytrzymaj 2 sekundy, żeby wezwać pomoc"
        >
          {children}
          <svg className="hold-ring" viewBox="0 0 100 100" aria-hidden>
            <circle cx="50" cy="50" r="48" pathLength="100" strokeDasharray={`${progress * 100} 100`} />
          </svg>
        </button>
      </div>
      {sub && <span className="hold-sub">{sub}</span>}
      <span className="hold-hint">
        <Icon name="clock" size={24} />
        {progress > 0 ? `Trzymaj… ${Math.ceil(((1 - progress) * ms) / 1000)} s` : `Przytrzymaj ${Math.round(ms / 1000)} s`}
      </span>
    </div>
  );
}
