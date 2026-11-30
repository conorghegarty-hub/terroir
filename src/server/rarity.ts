import "server-only";
import { loadCatalog, type Producer, type Tier } from "./catalog";
import { eligibleProducers, getQuestion } from "./questions";
import type { StoreState } from "./store/types";

export const MEASURED_MIN_SAMPLES = 50;
export const TIERS = {
  1: { name: "Grand Public", points: 10 },
  2: { name: "Amateur Éclairé", points: 25 },
  3: { name: "Connaisseur", points: 40 },
  4: { name: "Collectionneur", points: 60 },
  5: { name: "Secret du Terroir", points: 100 },
} as const;
export const MAX_SCORE = 7 * TIERS[5].points;

export interface RaritySnapshot {
  questionId: string;
  basis: "estimated" | "measured";
  sampleSize: number;
  takenAt: string;
  shares: Record<string, number>;
  estimatedTiers?: Record<string, Tier>;
}

export function measuredTier(share: number): Tier {
  if (share >= 0.20) return 1;
  if (share >= 0.08) return 2;
  if (share >= 0.03) return 3;
  if (share >= 0.01) return 4;
  return 5;
}

const seedTiers = new Map(loadCatalog().map(producer => [producer.id, producer.estimatedTier]));

export function scoreProducer(producer: Producer, snapshot: RaritySnapshot, daily = false) {
  const share = Object.hasOwn(snapshot.shares, producer.id) ? snapshot.shares[producer.id] : 0;
  const frozen = snapshot.estimatedTiers;
  const estimated = frozen
    ? (Object.hasOwn(frozen, producer.id) ? frozen[producer.id] : 1)
    : daily ? seedTiers.get(producer.id) ?? 1 : producer.estimatedTier;
  const tier = snapshot.basis === "measured" ? measuredTier(share) : estimated;
  return { tier, ...TIERS[tier], basis: snapshot.basis,
    ...(snapshot.basis === "measured" ? { sharePct: share * 100 } : {}) };
}

const priorShares = { 1: 0.25, 2: 0.12, 3: 0.05, 4: 0.02, 5: 0.005 };

export function smoothedShare(picks: number, samples: number, tier: Tier) {
  return (picks + 20 * priorShares[tier]) / (samples + 20);
}

export function buildSnapshot(state: StoreState, questionId: string, takenAt: number, before = takenAt): RaritySnapshot {
  const flagged = new Set(state.flags.filter(flag => flag.status !== "cleared").map(flag => flag.sessionId));
  const assisted = new Set(state.sessions.filter(session => session.assisted).map(session => session.id));
  const counts = new Map<string, number>();
  let sampleSize = 0;
  for (const submission of state.submissions) {
    if (submission.questionId !== questionId || submission.outcome !== "correct" || !submission.producerId
      || submission.answeredAt >= before || (flagged.has(submission.sessionId) || assisted.has(submission.sessionId))) continue;
    counts.set(submission.producerId, (counts.get(submission.producerId) ?? 0) + 1);
    sampleSize++;
  }
  const basis = sampleSize >= MEASURED_MIN_SAMPLES ? "measured" : "estimated";
  return { questionId, sampleSize, takenAt: new Date(takenAt).toISOString(), basis,
    shares: basis === "measured" ? Object.fromEntries(eligibleProducers(getQuestion(questionId), loadCatalog(state))
      .map(producer => [producer.id, smoothedShare(counts.get(producer.id) ?? 0, sampleSize, producer.estimatedTier)])) : {} };
}

export function latestSnapshot(state: StoreState, questionId: string, now: number): RaritySnapshot {
  const snapshot = state.snapshots.find(item => !item.challengeDate && item.value.questionId === questionId);
  if (snapshot && now - Date.parse(snapshot.value.takenAt) < 3_600_000) return snapshot.value;
  const value = buildSnapshot(state, questionId, now);
  if (snapshot) snapshot.value = value;
  else state.snapshots.push({ value });
  return value;
}

export function playerTitle(points: number, max = MAX_SCORE): string {
  const score = max > 0 ? points * MAX_SCORE / max : 0;
  if (score >= 650) return "Maître du Terroir";
  if (score >= 550) return "Le Sommelier";
  if (score >= 400) return "Le Collectionneur";
  if (score >= 250) return "Le Connaisseur";
  if (score >= 100) return "L'Amateur";
  return "L'Apprenti";
}

