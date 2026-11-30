/**
 * Engraved-style illustration of rolling vineyard hills: contour lines, vine rows
 * rendered as hatching, a lone tree and a distant village with a steeple.
 * Pure SVG strokes so it stays crisp and light.
 */
export function VineyardEngraving({ className }: { className?: string }) {
  // Vine rows on the middle hill: curved lines that follow the slope.
  const rowsMid = Array.from({ length: 26 }, (_, i) => {
    const x = 170 + i * 15;
    return `M${x} ${208 - Math.sin((i / 25) * Math.PI) * 22} q 6 22 ${10 + i * 0.6} 44`;
  });
  const rowsFront = Array.from({ length: 34 }, (_, i) => {
    const x = -10 + i * 22;
    const top = 262 - Math.sin(((i + 4) / 36) * Math.PI) * 26;
    return `M${x} ${top} q ${8 + i * 0.4} 30 ${18 + i * 0.9} 60`;
  });
  const contours = [0, 1, 2, 3, 4, 5].map(
    (i) => `M-20 ${150 + i * 7} C 120 ${118 + i * 7}, 220 ${126 + i * 6}, 360 ${148 + i * 6} S 620 ${120 + i * 7}, 780 ${150 + i * 6}`,
  );

  return (
    <svg viewBox="0 0 760 320" className={className} role="img" aria-label="Engraving of rolling vineyard hills with a distant village">
      <g fill="none" strokeLinecap="round">
        {/* sky hatching */}
        {Array.from({ length: 9 }, (_, i) => (
          <path key={`s${i}`} d={`M${60 + i * 70} ${40 + (i % 3) * 8} h ${40 + (i % 4) * 12}`} stroke="#b39a64" strokeWidth="0.6" opacity="0.5" />
        ))}

        {/* distant ridge contours */}
        {contours.map((d, i) => (
          <path key={`c${i}`} d={d} stroke="#b39a64" strokeWidth="0.7" opacity={0.75 - i * 0.08} />
        ))}

        {/* village & steeple on the far ridge */}
        <g stroke="#252525" strokeWidth="0.9" opacity="0.8">
          <path d="M520 128 v-26 l5 -10 l5 10 v26" />
          <path d="M525 92 v-8" />
          <path d="M500 128 v-10 h14 v10 M532 128 v-12 h16 v12 M552 128 v-8 h12 v8" />
          <path d="M498 118 l9 -6 l9 6 M530 116 l10 -7 l10 7 M550 120 l8 -5 l8 5" />
        </g>

        {/* middle hill */}
        <path d="M120 230 C 230 170, 420 168, 560 214 S 720 236, 780 226" stroke="#252525" strokeWidth="1.1" />
        {rowsMid.map((d, i) => (
          <path key={`m${i}`} d={d} stroke="#243d32" strokeWidth="0.8" opacity="0.7" />
        ))}

        {/* front hill */}
        <path d="M-20 270 C 120 226, 300 226, 430 258 S 650 290, 780 262" stroke="#252525" strokeWidth="1.2" />
        {rowsFront.map((d, i) => (
          <path key={`f${i}`} d={d} stroke="#243d32" strokeWidth="0.9" opacity="0.75" />
        ))}

        {/* a winding track */}
        <path d="M300 320 C 330 296, 380 286, 410 262 S 470 236, 500 222" stroke="#b39a64" strokeWidth="1" opacity="0.9" />
        <path d="M318 320 C 345 298, 392 290, 420 266 S 478 240, 506 224" stroke="#b39a64" strokeWidth="0.6" opacity="0.6" />

        {/* lone tree */}
        <g stroke="#252525" strokeWidth="0.9">
          <path d="M640 244 v-34 M640 222 l-10 -10 M640 216 l12 -12" />
          <path
            d="M612 206 c-6 -14 6 -26 18 -24 c2 -14 22 -16 28 -4 c14 -2 22 12 14 22 c8 10 -2 22 -14 18 c-6 10 -24 10 -30 0 c-12 4 -22 -4 -16 -12 z"
            fill="#f7f2e8"
          />
          {Array.from({ length: 10 }, (_, i) => (
            <path key={`t${i}`} d={`M${620 + i * 5} ${194 + (i % 3) * 5} l3 4`} strokeWidth="0.6" opacity="0.7" />
          ))}
        </g>
      </g>
    </svg>
  );
}

/** Small ornamental divider: a vine tendril between two gold rules. */
export function Tendril({ className }: { className?: string }) {
  return (
    <div className={`rule-ornament ${className ?? ""}`} aria-hidden>
      <svg width="46" height="14" viewBox="0 0 46 14" fill="none" stroke="currentColor" strokeWidth="0.9">
        <path d="M2 7 h12 M32 7 h12" />
        <path d="M14 7 c3 -6 9 -6 9 0 c0 6 6 6 9 0" />
        <circle cx="23" cy="7" r="1.4" fill="currentColor" />
      </svg>
    </div>
  );
}
