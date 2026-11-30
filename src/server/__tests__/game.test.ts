import "server-only";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GameService } from "../game";
import { FileStore } from "../store/file";

describe("server-authoritative timing", () => {
  let directory: string;
  let store: FileStore;
  let game: GameService;
  let now: number;
  const player = "player";

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "terroir-test-"));
    store = new FileStore(directory);
    now = Date.parse("2026-12-01T12:00:00Z");
    game = new GameService(store, () => now);
    await store.transaction(state => {
      state.dailyOverrides.push({ date: "2026-12-01", questions: [
        "region:bordeaux", "app:margaux", "region:champagne", "app:pauillac",
        "app:cornas", "app:meursault", "app:arbois",
      ] });
    });
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it("rejects early answers and flags them without consuming the round", async () => {
    const session = await game.start(player, "daily");
    const served = (await game.serve(session.id, player))!;
    expect(served.openAt - served.servedAt).toBe(3_000);
    expect(served.deadline - served.openAt).toBe(26_500);
    expect(await game.answer(session.id, player, { round: 1, answer: "Margaux" })).toMatchObject({ outcome: "early" });
    expect((await store.read()).flags).toMatchObject([{ reason: "early_answer", count: 1 }]);
    now = served.openAt;
    expect(await game.answer(session.id, player, { round: 1, answer: "Margaux" })).toMatchObject({ outcome: "correct" });
  });

  it("times out past the deadline and never scores a late retry", async () => {
    const session = await game.start(player, "daily");
    const served = (await game.serve(session.id, player))!;
    now = served.deadline + 1;
    const input = { round: 1, answer: "Margaux" };
    expect(await game.answer(session.id, player, input)).toMatchObject({ outcome: "timeout", points: 0 });
    expect(await game.answer(session.id, player, input)).toMatchObject({ outcome: "timeout", points: 0 });
    expect((await store.read()).submissions).toHaveLength(1);
  });

  it("awards zero when a producer has already scored in the game", async () => {
    const session = await game.start(player, "daily");
    now = (await game.serve(session.id, player))!.openAt + 2_000;
    expect(await game.answer(session.id, player, { round: 1, answer: "Château Margaux" })).toMatchObject({ outcome: "correct" });
    now = (await game.serve(session.id, player))!.openAt;
    expect(await game.answer(session.id, player, { round: 2, answer: "Margaux" })).toMatchObject({ outcome: "duplicate", points: 0 });
  });

  it("accepts only a previously offered producer and persists one scored attempt", async () => {
    const sessions = await Promise.all([game.start(player, "daily"), game.start(player, "daily")]);
    expect(sessions[1]).toMatchObject({ id: sessions[0].id, scoredDaily: true, resumed: true });
    expect((await store.read()).sessions).toHaveLength(1);
    const { id } = sessions[0];
    now = (await game.serve(id, player))!.openAt;
    expect(await game.answer(id, player, { round: 1, answer: "Coutet" })).toMatchObject({ outcome: "ambiguous" });
    expect(await game.answer(id, player, { round: 1, answer: "", confirmProducerId: "chateau-margaux" }))
      .toMatchObject({ outcome: "invalid_confirmation" });
    expect(await game.answer(id, player, { round: 1, answer: "", confirmProducerId: "chateau-coutet-barsac" }))
      .toMatchObject({ outcome: "correct" });
  });

  it("uses the frozen daily tier after an editorial tier change", async () => {
    const { id } = await game.start(player, "daily");
    await store.transaction(state => {
      state.overlays.push({ kind: "edit", id: "chateau-margaux", changes: { estimatedTier: 5 } });
    });
    now = (await game.serve(id, player))!.openAt + 2_500;
    expect(await game.answer(id, player, { round: 1, answer: "Château Margaux" }))
      .toMatchObject({ outcome: "correct", basis: "estimated", tier: 1, points: 10 });
  });

  it("scores 700 for seven distinct tier-five producers and records the daily stats", async () => {
    const { id } = await game.start(player, "daily");
    const answers = [
      "Château Fonbadet", "Château Ferrière", "Jérôme Prévost", "Château Pibran",
      "Domaine Franck Balthazar", "Domaine Jean-Philippe Fichet", "Domaine Lucien Aviet",
    ];
    for (const [index, answer] of answers.entries()) {
      const served = (await game.serve(id, player))!;
      now = served.openAt + 2_500;
      expect(await game.answer(id, player, { round: index + 1, answer }))
        .toMatchObject({ outcome: "correct", points: 100, totalScore: (index + 1) * 100 });
    }
    expect(await game.results(id, player)).toMatchObject({
      score: 700, title: "Maître du Terroir", personalBest: 700, streak: 1,
    });
    const replay = await game.start(player, "daily");
    expect(replay.id).not.toBe(id);
    expect(replay.scoredDaily).toBe(false);
  });
});

