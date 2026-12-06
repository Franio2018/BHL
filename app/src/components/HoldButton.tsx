// Przycisk „przytrzymaj N s” z pierścieniem postępu (W-05.1). Puszczenie przed czasem nic nie robi.
// Wygląd jak na makiecie 01: czerwona tarcza z poświatą; pierścień postępu wokół tarczy to nie ozdoba.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './icons.tsx';

export const SOS_HOLD_MS = 2_000;

/** `children`: treść tarczy; `sub`: podpis pod tarczą (np. „dla ciebie lub osoby obok”). Cały przycisk przyjmuje dotyk. */
export function HoldButton({ ms = SOS_HOLD_MS, onHold, className, children, sub }: { ms?: number; onHold: () => void; className?: string; children: ReactNode; sub?: ReactNode }) {
  const [progress, setProgress] = useState(0);
  const start = useRef<number | null>(null);
  const raf = useRef<number>(0);
  const done = useRef(false);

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

  return (
    <button
      className={`${className ?? ''} hold`}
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
      <span className="hold-disc">
        {children}
        <svg className="hold-ring" viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="50" r="48" pathLength="100" strokeDasharray={`${progress * 100} 100`} />
        </svg>
      </span>
      {sub && <span className="hold-sub">{sub}</span>}
      <span className="hold-hint">
        <Icon name="clock" size={24} />
        {progress > 0 ? `Trzymaj… ${Math.ceil(((1 - progress) * ms) / 1000)} s` : `Przytrzymaj ${Math.round(ms / 1000)} s`}
      </span>
    </button>
  );
}
