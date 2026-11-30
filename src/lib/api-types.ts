// Shared request/response contract between route handlers and client screens.
// Client-safe: contains no producer data.

export type GameMode = "daily" | "practice" | "regional" | "expert" | "room";

export interface PublicQuestion {
  id: string;                 // opaque question id, e.g. "app:cornas" (geography is public)
  kind: "region" | "appellation";
  name: string;               // "Cornas"
  country: string;
  regionName: string;         // "Northern Rhône"
  subregion?: string;         // "Côte de Nuits"
  scope?: string;             // eligibility note
  difficulty: number;         // 1–7
  roundLabel: string;         // "The Connoisseur"
  lat: number;
  lon: number;
}

export interface StartGameRequest { mode: GameMode; region?: string; roomCode?: string; assisted?: boolean }
export interface StartGameResponse {
  sessionId: string;
  mode: GameMode;
  totalRounds: number;        // 7
  timeLimitSec: number;       // 25, or 15 in expert mode
  readSec: number;            // 3
  challengeNumber?: number;   // daily only
  assisted?: boolean;
  ranked: boolean;            // false for practice, or for a daily replay
  resumeRound?: number;       // when resuming an unfinished session
  totalScore: number;
}

export interface RoundResponse {
  round: number;              // 1-based
  question: PublicQuestion;
  serverNow: number;          // epoch ms, for clock-offset correction
  servedAt: number;
  openAt: number;             // servedAt + readSec*1000
  deadline: number;           // openAt + limit (excludes server grace)
  totalScore: number;
}

export type AnswerOutcome =
  | "correct"
  | "wrong_appellation"
  | "unrecognised"
  | "duplicate"
  | "timeout"
  | "ambiguous"
  | "early"
  | "invalid";

export interface RevealedProducer {
  country: string;
  officialWebsite?: string | null;
  id: string;
  name: string;
  commune: string;
  regionName: string;
  appellationNames: string[];
  type: string;               // "Domaine", "Château", "Maison", "Cooperative", "Grower", "Estate"
  description: string;
  verificationStatus: "editorial" | "verified" | "disputed";
  sourceUrl: string | null;
}

export interface AnswerRequest { round: number; answer: string; confirmProducerId?: string }
export interface AnswerResponse {
  outcome: AnswerOutcome;
  message: string;            // human sentence for the verdict line
  producer?: RevealedProducer;
  tier?: { level: number; name: string; points: number };
  basis?: "estimated" | "measured";
  sharePct?: number;          // only when basis === "measured"
  sampleSize?: number;
  points: number;
  totalScore: number;
  candidates?: { id: string; name: string; commune: string }[]; // outcome === "ambiguous"
  canRequestReview?: boolean;
  finished: boolean;          // true after round 7 is judged
}

export interface RoundResult {
  round: number;
  question: PublicQuestion;
  answer: string | null;
  outcome: AnswerOutcome;
  producer?: RevealedProducer;
  tierLevel: number | null;
  points: number;
  responseMs: number | null;
  basis?: "estimated" | "measured";
}

export interface ResultsResponse {
  sessionId: string;
  mode: GameMode;
  ranked: boolean;
  challengeNumber?: number;
  dateKey?: string;
  totalScore: number;
  correctCount: number;
  title: string;
  rarest?: { round: number; producerName: string; tierLevel: number };
  rounds: RoundResult[];
  rank?: { position: number; of: number } | null;
  personalBest: number | null;
  streak: number;
  review: { questionId: string; questionName: string; producers: { name: string; commune: string; tierLevel: number }[]; total: number }[];
  shareText: string;
}

export interface PlayerResponse {
  playerId: string;
  displayName: string | null;
  personalBest: number | null;
  streak: number;
  gamesPlayed: number;
  dailyPlayedToday: boolean;
  todayScore: number | null;
  activeCompetitiveSession: string | null;
  history: { dateKey: string; challengeNumber: number; score: number }[];
}

export interface GeoResponse {
  regions: { id: string; name: string; frenchName: string; country: string; lat: number; lon: number }[];
  appellations: { id: string; name: string; region: string; subregion?: string; lat: number; lon: number; difficulty: number }[];
}

export interface AtlasResponse {
  locked?: boolean;
  total: number;
  producers: (RevealedProducer & { appellationIds: string[]; region: string })[];
}

export interface RoomState {
  code: string;
  status: "lobby" | "playing" | "finished";
  hostPlayerId: string;
  isHost: boolean;
  mode: "room";
  round: number;
  totalRounds: number;
  players: { playerId: string; name: string; score: number; answeredCurrent: boolean; totalResponseMs: number; sessionId?: string }[];
  winner?: { playerId: string; name: string } | null;
  mySessionId?: string;
}

export interface LeaderboardResponse {
  dateKey: string;
  challengeNumber: number;
  total: number;
  entries: { position: number; displayName: string; score: number; correctCount: number; tiers: (number | null)[]; isMe: boolean }[];
}

export interface StatsResponse {
  coverage: {
    producers: number;
    appellations: number;
    regions: number;
    byRegion: { region: string; name: string; country: string; producers: number; appellations: number }[];
    byType: { type: string; count: number }[];
    verification: { editorial: number; verified: number; disputed: number };
  };
  play: {
    gamesCompleted: number;
    dailyCompletions: number;
    correctAnswers: number;
    questionsWithMeasuredRarity: number;
    questionsTotal: number;
  };
  me?: { gamesPlayed: number; personalBest: number | null; averageScore: number | null; streak: number; tierCounts: number[] };
}

export interface SuggestResponse { suggestions?: string[]; hint?: string }
