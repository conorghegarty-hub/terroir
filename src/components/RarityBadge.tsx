import { tierByLevel, type TierInfo } from "@/lib/tiers";

interface Props {
  level: number;
  size?: number;
  showName?: boolean;
  className?: string;
}

/** Engraved seal for a rarity tier: concentric rings, beaded border and roman numeral. */
export function RarityBadge({ level, size = 72, showName = true, className }: Props) {
  const tier: TierInfo = tierByLevel(level);
  const beads = Array.from({ length: 36 }, (_, i) => (i / 36) * Math.PI * 2);
  const isSecret = tier.level === 5;

  return (
    <figure className={`inline-flex flex-col items-center gap-1.5 ${className ?? ""}`}>
      <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`${tier.name}, tier ${tier.numeral}`}>
        <circle cx="50" cy="50" r="47" fill={isSecret ? "#451c2b" : "#f7f2e8"} stroke={tier.ink} strokeWidth="1.2" />
        <circle cx="50" cy="50" r="43" fill="none" stroke={isSecret ? "#b39a64" : tier.ink} strokeWidth="0.6" />
        {beads.map((a, i) => (
          <circle
            key={i}
            cx={50 + Math.cos(a) * 39.5}
            cy={50 + Math.sin(a) * 39.5}
            r="0.9"
            fill={isSecret ? "#b39a64" : tier.ink}
            opacity="0.8"
          />
        ))}
        <circle cx="50" cy="50" r="35" fill="none" stroke={isSecret ? "#b39a64" : tier.ink} strokeWidth="0.6" />
        {/* vine leaf sprigs */}
        <g stroke={isSecret ? "#b39a64" : tier.ink} strokeWidth="0.7" fill="none" opacity="0.75">
          <path d="M30 66 Q40 72 50 70 Q60 72 70 66" />
          <path d="M36 68 q-2 -4 1 -6 M44 70 q-1 -4 2 -5 M56 70 q1 -4 -2 -5 M64 68 q2 -4 -1 -6" />
        </g>
        <text
          x="50"
          y="55"
          textAnchor="middle"
          fontFamily="var(--font-cormorant), Georgia, serif"
          fontSize={tier.numeral.length > 2 ? 22 : 26}
          fontWeight={600}
          fill={isSecret ? "#d8c9a3" : tier.ink}
        >
          {tier.numeral}
        </text>
        <text
          x="50"
          y="33"
          textAnchor="middle"
          fontFamily="var(--font-inter), sans-serif"
          fontSize="5.2"
          letterSpacing="1.4"
          fill={isSecret ? "#d8c9a3" : tier.ink}
        >
          {tier.points} PTS
        </text>
      </svg>
      {showName && (
        <figcaption className="font-display text-base italic" style={{ color: tier.ink === "#5d5650" ? "#252525" : tier.ink }}>
          {tier.name}
        </figcaption>
      )}
    </figure>
  );
}

/** Tiny inline marker used in progress rows and share cards. */
export function TierPip({ level, size = 22 }: { level: number | null; size?: number }) {
  if (!level) {
    return (
      <svg width={size} height={size} viewBox="0 0 20 20" aria-label="No points">
        <circle cx="10" cy="10" r="8.5" fill="none" stroke="#b39a64" strokeWidth="0.8" strokeDasharray="1.5 1.5" />
      </svg>
    );
  }
  const t = tierByLevel(level);
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-label={t.name}>
      <circle cx="10" cy="10" r="8.5" fill={t.level === 5 ? "#451c2b" : "#f7f2e8"} stroke={t.ink} strokeWidth="0.9" />
      <text
        x="10"
        y="13.2"
        textAnchor="middle"
        fontSize={t.numeral.length > 2 ? 6.5 : 8}
        fontFamily="var(--font-cormorant), Georgia, serif"
        fontWeight={600}
        fill={t.level === 5 ? "#d8c9a3" : t.ink}
      >
        {t.numeral}
      </text>
    </svg>
  );
}
