"use client";

/** Seven-segment progress indicator. `results` holds tier level (1–5), 0 for a miss, or null if unplayed. */
export function RoundProgress({ total = 7, current, results }: { total?: number; current: number; results?: (number | null)[] }) {
  return (
    <div className="flex gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={current}>
      {Array.from({ length: total }, (_, i) => {
        const r = results?.[i];
        const done = i < current - 1 || (r !== undefined && r !== null);
        const active = i === current - 1;
        return (
          <span
            key={i}
            className="h-[3px] flex-1 rounded-[1px] transition-colors"
            style={{
              background: done ? (r === 0 ? "#b39a64" : "#451c2b") : active ? "#6b3446" : "rgba(179,154,100,0.3)",
              opacity: active && !done ? 0.75 : 1,
            }}
          />
        );
      })}
    </div>
  );
}

/** Circular countdown. Turns burgundy in the final five seconds. */
export function TimerRing({ remaining, total, size = 76, label }: { remaining: number; total: number; size?: number; label?: string }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(1, remaining / total));
  const urgent = remaining <= 5;
  const color = urgent ? "#451c2b" : "#243d32";
  const secs = Math.max(0, Math.ceil(remaining));
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} className="-rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(179,154,100,0.35)" strokeWidth="3" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={urgent ? 4 : 3}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          strokeLinecap="butt"
          style={{ transition: "stroke-dashoffset 120ms linear, stroke 200ms" }}
        />
      </svg>
      <span
        className="absolute font-display tabular-nums"
        style={{ color, fontSize: size * 0.34, fontWeight: urgent ? 600 : 500 }}
        aria-live={urgent ? "assertive" : "off"}
        aria-label={label ?? `${secs} seconds remaining`}
      >
        {secs}
      </span>
    </div>
  );
}
