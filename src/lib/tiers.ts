// Public, client-safe constants for the five rarity tiers.
export type TierKey = "grand-public" | "amateur-eclaire" | "connaisseur" | "collectionneur" | "secret";

export interface TierInfo {
  key: TierKey;
  level: 1 | 2 | 3 | 4 | 5;
  name: string;
  points: number;
  numeral: string;
  ink: string;
}

export const TIERS: TierInfo[] = [
  { key: "grand-public", level: 1, name: "Grand Public", points: 10, numeral: "I", ink: "#5d5650" },
  { key: "amateur-eclaire", level: 2, name: "Amateur Éclairé", points: 25, numeral: "II", ink: "#243d32" },
  { key: "connaisseur", level: 3, name: "Connaisseur", points: 40, numeral: "III", ink: "#8a7443" },
  { key: "collectionneur", level: 4, name: "Collectionneur", points: 60, numeral: "IV", ink: "#451c2b" },
  { key: "secret", level: 5, name: "Secret du Terroir", points: 100, numeral: "V", ink: "#451c2b" },
];

export function tierByLevel(level: number): TierInfo {
  return TIERS[Math.min(5, Math.max(1, Math.round(level))) - 1];
}

export function tierByName(name: string): TierInfo | undefined {
  return TIERS.find((t) => t.name === name || t.key === name);
}

export const PLAYER_TITLES: { min: number; title: string }[] = [
  { min: 650, title: "Maître du Terroir" },
  { min: 550, title: "Le Sommelier" },
  { min: 400, title: "Le Collectionneur" },
  { min: 250, title: "Le Connaisseur" },
  { min: 100, title: "L'Amateur" },
  { min: 0, title: "L'Apprenti" },
];

export function playerTitle(score: number): string {
  return PLAYER_TITLES.find((t) => score >= t.min)!.title;
}

export const ROUND_LABELS = [
  "The Introduction",
  "The Enthusiast",
  "The Collector",
  "The Connoisseur",
  "The Specialist",
  "The Sommelier",
  "The Master",
];

export function parisDateKey(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** Daily challenge number: days since 2026-12-01 (Europe/Paris), plus one. */
export function challengeNumber(d = new Date()): number {
  const key = parisDateKey(d);
  const days = Math.round((Date.parse(key + "T00:00:00Z") - Date.parse("2026-12-01T00:00:00Z")) / 86_400_000);
  return days + 1;
}
