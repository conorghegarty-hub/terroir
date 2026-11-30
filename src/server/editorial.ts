import "server-only";
import { loadCatalog, type CatalogOverlay } from "./catalog";
import type { Store, StoreState } from "./store/types";

function applyOverlay(state: StoreState, overlay: CatalogOverlay): void {
  state.overlays.push(overlay);
  const catalog = loadCatalog(state);
  if (overlay.kind !== "alias") state.snapshots = state.snapshots.filter(item => item.challengeDate);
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
}

export function saveCatalogOverlay(store: Store, overlay: CatalogOverlay): Promise<void> {
  return store.transaction(state => applyOverlay(state, overlay));
}

export function resolveReview(store: Store, requestId: string,
  decision: { producerId: string; addition?: Extract<CatalogOverlay, { kind: "add" }>; relationship?: Extract<CatalogOverlay, { kind: "relationship" }>["relationship"] } | "reject") {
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
    if (!producer) throw new Error(`Unknown producer: ${decision.producerId}`);
    if (decision.relationship) {
      applyOverlay(state, { kind: "relationship", id: producer.id, relationship: decision.relationship });
    } else if (!decision.addition) {
      applyOverlay(state, { kind: "alias", id: producer.id, alias: submission.answer.trim() });
    }
    request.status = "accepted";
    request.producerId = producer.id;
    return request;
  });
}

