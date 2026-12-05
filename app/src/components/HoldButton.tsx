// Przycisk „przytrzymaj N s” z pierścieniem postępu (W-05.1). Puszczenie przed czasem nic nie robi.
import { useEffect, useRef, useState, type ReactNode } from 'react';

export const SOS_HOLD_MS = 2_000;

export function HoldButton({ ms = SOS_HOLD_MS, onHold, className, children }: { ms?: number; onHold: () => void; className?: string; children: ReactNode }) {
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
      {children}
      <span className="hold-ring" style={{ background: `conic-gradient(#fff ${progress * 360}deg, rgba(255,255,255,0.25) 0)` }} aria-hidden>
        <span>{progress > 0 ? `${Math.ceil(((1 - progress) * ms) / 1000)}` : '2 s'}</span>
      </span>
      <span className="big-sub">{progress > 0 ? 'trzymaj…' : 'przytrzymaj 2 s'}</span>
    </button>
  );
}
