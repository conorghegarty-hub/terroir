"use client";

import { CORSICA_PATH, FRANCE_PATH, MAP_VIEWBOX, RIVERS, project, riverPath } from "@/lib/france";

export interface MapPoint {
  id: string;
  label: string;
  lat: number;
  lon: number;
  /** Larger marker for whole regions. */
  kind?: "region" | "appellation";
}

interface Props {
  points?: MapPoint[];
  highlightId?: string | null;
  onSelect?: (id: string) => void;
  showLabels?: boolean;
  className?: string;
  title?: string;
}

/**
 * Engraved-style schematic map of France. Only geography: it never shows producers.
 */
export function FranceMap({ points = [], highlightId, onSelect, showLabels = false, className, title }: Props) {
  const { w, h } = MAP_VIEWBOX;
  const highlighted = points.find((p) => p.id === highlightId);

  return (
    <svg
      viewBox={`-2 -2 ${w + 4} ${h + 4}`}
      className={className}
      role="img"
      aria-label={title ?? (highlighted ? `Map of France showing ${highlighted.label}` : "Map of France's wine regions")}
    >
      <defs>
        <pattern id="hatch" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <line x1="0" y1="0" x2="0" y2="1.6" stroke="#b39a64" strokeWidth="0.18" opacity="0.55" />
        </pattern>
      </defs>

      {/* Coastline shadow (engraved offset line) */}
      <path d={FRANCE_PATH} transform="translate(0.6 0.6)" fill="none" stroke="#b39a64" strokeWidth="0.25" opacity="0.5" />
      <path d={FRANCE_PATH} fill="url(#hatch)" stroke="#252525" strokeWidth="0.35" strokeLinejoin="round" />
      <path d={CORSICA_PATH} fill="url(#hatch)" stroke="#252525" strokeWidth="0.35" strokeLinejoin="round" />

      {RIVERS.map((r, i) => (
        <path key={i} d={riverPath(r)} fill="none" stroke="#243d32" strokeWidth="0.22" opacity="0.45" strokeLinecap="round" />
      ))}

      {points.map((p) => {
        const [x, y] = project(p.lat, p.lon);
        const active = p.id === highlightId;
        const r = p.kind === "region" ? 1.5 : 0.9;
        return (
          <g
            key={p.id}
            onClick={onSelect ? () => onSelect(p.id) : undefined}
            style={{ cursor: onSelect ? "pointer" : undefined }}
            role={onSelect ? "button" : undefined}
            aria-label={onSelect ? p.label : undefined}
            tabIndex={onSelect ? 0 : undefined}
            onKeyDown={
              onSelect
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect(p.id);
                    }
                  }
                : undefined
            }
          >
            {/* larger invisible hit target */}
            {onSelect && <circle cx={x} cy={y} r={3} fill="transparent" />}
            {active && <circle cx={x} cy={y} r={r + 2.2} fill="none" stroke="#451c2b" strokeWidth="0.3" />}
            <circle
              cx={x}
              cy={y}
              r={active ? r + 0.5 : r}
              fill={active ? "#451c2b" : p.kind === "region" ? "#f7f2e8" : "#243d32"}
              stroke={active ? "#451c2b" : "#252525"}
              strokeWidth="0.3"
            />
            {(showLabels || active) && (
              <text
                x={x + r + 1.2}
                y={y + 0.9}
                fontSize={active ? 3 : 2.4}
                fontFamily="var(--font-cormorant), Georgia, serif"
                fill={active ? "#451c2b" : "#252525"}
                style={{ paintOrder: "stroke" }}
                stroke="#f7f2e8"
                strokeWidth="0.6"
              >
                {p.label}
              </text>
            )}
          </g>
        );
      })}

      {/* compass rose, bottom-left */}
      <g transform="translate(8 92)" stroke="#b39a64" fill="none" strokeWidth="0.25">
        <circle r="3" />
        <path d="M0 -4.5 L0.7 0 L0 4.5 L-0.7 0 Z" fill="#b39a64" opacity="0.6" />
        <text y="-5.2" fontSize="2.2" textAnchor="middle" fill="#5d5650" stroke="none" fontFamily="var(--font-cormorant), Georgia, serif">
          N
        </text>
      </g>
    </svg>
  );
}
