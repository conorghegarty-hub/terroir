import "server-only";
import type { CatalogOverlay } from "../catalog";
import type { Challenge } from "../challenges";
import type { GameSession, FinalOutcome } from "../game";
import type { RaritySnapshot } from "../rarity";

export interface Player { id: string; displayName?: string }
export interface Submission {
  id: string;
  sessionId: string;
  questionId: string;
  producerId?: string;
  challengeDate?: string;
  round: number;
  answer: string;
  points: number;
  outcome: FinalOutcome;
  answeredAt: number;
  matchedVia?: "exact" | "alias" | "fuzzy";
}
export interface Room {
  code: string;
  hostId: string;
  seed: string;
  playerIds: string[];
  names?: Record<string, string>;
  status: "lobby" | "playing" | "finished";
  questions?: string[];
  roundServedAt?: number[];
}
export interface ReviewRequest {
  id: string;
  submissionId: string;
  note?: string;
  answer?: string;
  questionId?: string;
  questionName?: string;
  createdAt?: string;
  suggestedMatches?: string[];
  playerEvidence?: { text?: string; url?: string };
  status: "pending" | "accepted" | "rejected";
  producerId?: string;
}
export interface Flag {
  sessionId: string;
  reason: "early_answer" | "fast_answers" | "ip_completions";
  count: number;
  status: "pending" | "cleared" | "confirmed";
}
export interface StoreState {
  sessions: GameSession[];
  players: Player[];
  submissions: Submission[];
  rooms: Room[];
  reviewRequests: ReviewRequest[];
  overlays: CatalogOverlay[];
  dailyOverrides: { date: string; questions: string[] }[];
  challenges: Challenge[];
  snapshots: { challengeDate?: string; value: RaritySnapshot }[];
  flags: Flag[];
}
export interface Store {
  read(): Promise<StoreState>;
  transaction<T>(update: (state: StoreState) => T): Promise<T>;
}
export function emptyState(): StoreState {
  return { sessions: [], players: [], submissions: [], rooms: [], reviewRequests: [],
    overlays: [], dailyOverrides: [], challenges: [], snapshots: [], flags: [] };
}

export const tables = {
  sessions: "sessions", players: "players", submissions: "submissions", rooms: "rooms",
  reviewRequests: "review_requests", overlays: "admin_overlays", dailyOverrides: "daily_overrides",
  challenges: "challenges", snapshots: "rarity_snapshots", flags: "flags",
} as const satisfies Record<keyof StoreState, string>;

export function validateState(state: StoreState): void {
  const seen = new Set<string>();
  for (const session of state.sessions) {
    if (!session.scoredDaily || !session.challengeDate) continue;
    const key = JSON.stringify([session.playerId, session.challengeDate]);
    if (seen.has(key)) throw new Error("Player already has a scored attempt on that date");
    seen.add(key);
  }
}

