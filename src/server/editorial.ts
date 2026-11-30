import "server-only";
import { loadCatalog, type CatalogOverlay } from "./catalog";
import { getQuestion, isEligible } from "./questions";
import { scoreProducer } from "./rarity";
import type { Store, StoreState } from "./store/types";

function applyOverlay(state: StoreState, overlay: CatalogOverlay): void {
  state.overlays.push(overlay);
  const catalog = loadCatalog(state);
  if (overlay.kind !== "merge") return;
  const target = catalog.find(producer => producer.id === overlay.into)!;
  for (const submission of state.submissions) {
    if (submission.producerId === overlay.id) submission.producerId = target.id;
  }
  for (const request of state.reviewRequests) {
    if (request.producerId === overlay.id) request.producerId = target.id;
  }
  for (const session of state.sessions) {
    for (const round of session.rounds) {
      if (round.result?.producer?.id === overlay.id) round.result.producer = target;
    }
  }
  for (const { value, challengeDate } of state.snapshots) {
    if (challengeDate) continue;
    if (!Object.hasOwn(value.shares, overlay.id)) continue;
    value.shares = {
      ...value.shares,
      [target.id]: (Object.hasOwn(value.shares, target.id) ? value.shares[target.id] : 0) + value.shares[overlay.id],
    };
    delete value.shares[overlay.id];
  }
}

export function saveCatalogOverlay(store: Store, overlay: CatalogOverlay): Promise<void> {
  return store.transaction(state => applyOverlay(state, overlay));
}

export function resolveReview(store: Store, requestId: string,
  decision: { producerId: string; addition?: Extract<CatalogOverlay, { kind: "add" }> } | "reject") {
  return store.transaction(state => {
    const request = state.reviewRequests.find(item => item.id === requestId);
    if (!request || request.status !== "pending") throw new Error("No pending review request");
    if (decision === "reject") {
      request.status = "rejected";
      return request;
    }
    const submission = state.submissions.find(item => item.id === request.submissionId);
    if (!submission) throw new Error("Unknown submission");
    if (decision.addition) {
      if (decision.addition.id !== decision.producerId) throw new Error("Review producer does not match the addition");
      applyOverlay(state, decision.addition);
    }
    const producer = loadCatalog(state).find(item => item.id === decision.producerId);
    if (!producer || !isEligible(producer, getQuestion(submission.questionId))) {
      throw new Error("Producer is ineligible for this question");
    }
    request.status = "accepted";
    request.producerId = producer.id;
    if (!submission.challengeDate) return request;

    const session = state.sessions.find(item => item.id === submission.sessionId);
    if (!session) throw new Error("Unknown session");
    const round = session.rounds[submission.round - 1];
    const snapshot = state.snapshots.find(item =>
      item.challengeDate === submission.challengeDate && item.value.questionId === submission.questionId)?.value;
    if (!snapshot) throw new Error("Missing daily rarity snapshot");
    const duplicate = session.rounds.some(item => item.points > 0 && item.result?.producer?.id === producer.id);
    round.result = duplicate
      ? { outcome: "duplicate", producer, points: 0, message: "Already named this game" }
      : { outcome: "correct", producer, ...scoreProducer(producer, snapshot, true), sampleSize: snapshot.sampleSize };
    round.points = round.result.points;
    Object.assign(submission, { producerId: producer.id, points: round.points, outcome: round.result.outcome });
    return request;
  });
}

