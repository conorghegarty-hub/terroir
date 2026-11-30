import "server-only";
import { describe, expect, it } from "vitest";
import { loadCatalog, parseProducers } from "../catalog";
import { challengeNumber, generateDaily, parisDateKey, shiftDate } from "../challenges";
import { createMatcher } from "../matcher";
import { eligibleProducers, playableQuestions } from "../questions";
import { buildSnapshot, MAX_SCORE, measuredTier, playerTitle, scoreProducer, TIERS } from "../rarity";
import { emptyState } from "../store/types";

const catalog = loadCatalog();
const match = createMatcher(catalog);

describe("catalog and coverage", () => {
  it("validates the data and covers every difficulty", () => {
    const questions = playableQuestions(catalog);
    expect(new Set(questions.map(question => question.difficulty))).toEqual(new Set([1, 2, 3, 4, 5, 6, 7]));
    for (const question of questions) {
      expect(eligibleProducers(question, catalog).length).toBeGreaterThanOrEqual(question.difficulty <= 3 ? 12 : 6);
    }
    expect(new Set(catalog.map(producer => producer.id)).size).toBe(catalog.length);
    expect(catalog.every(producer => producer.verification.status === "editorial"
      && producer.verification.sourceUrl === null && producer.verification.verifiedAt === null)).toBe(true);
  });

  it("reports source lines for parser failures", () => {
    expect(() => parseProducers({ test: "\n// comment\nEstate | | Village | E | unknown | 2" })).toThrow("test:3");
    expect(() => parseProducers({ test: "Estate | | Village | E | margaux | 0" })).toThrow("test:1");
  });
});

describe("matching", () => {
  it.each([
    ["chateau margaux", "app:margaux", "Château Margaux"],
    ["Château Margaux", "app:margaux", "Château Margaux"],
    ["CHATEAU MARGAUX", "app:margaux", "Château Margaux"],
    ["margaux", "app:margaux", "Château Margaux"],
    ["Leoville Las Cases", "app:saint-julien", "Château Léoville Las Cases"],
    ["las cases", "app:saint-julien", "Château Léoville Las Cases"],
    ["Leoville-Las-Cases", "app:saint-julien", "Château Léoville Las Cases"],
    ["Domaine Tempier", "app:bandol", "Domaine Tempier"],
    ["tempier", "app:bandol", "Domaine Tempier"],
    ["Clape", "app:cornas", "Domaine Auguste Clape"],
    ["Guigal", "app:cote-rotie", "E. Guigal"],
    ["Coche Dury", "app:meursault", "Domaine Coche-Dury"],
    ["coche-dury", "app:meursault", "Domaine Coche-Dury"],
    ["Rayas", "app:chateauneuf-du-pape", "Château Rayas"],
    ["Lafitte", "app:pauillac", "Château Lafite Rothschild"],
    ["Jaboulet", "app:cornas", "Paul Jaboulet Aîné"],
    ["Overnoy", "app:arbois", "Maison Pierre Overnoy"],
    ["Selosse", "region:champagne", "Jacques Selosse"],
    ["Trimbach", "region:alsace", "Maison Trimbach"],
    ["DRC", "app:vosne-romanee", "Domaine de la Romanée-Conti"],
  ] as const)("resolves %s in %s", (input, question, name) => {
    expect(match(input, question)).toMatchObject({ outcome: "correct", producer: { name } });
  });

  it("uses the question to choose the Coutet estate", () => {
    expect(match("Coutet", "app:sauternes")).toMatchObject({ outcome: "correct", producer: { commune: "Barsac" } });
    expect(match("Coutet", "app:saint-emilion")).toMatchObject({ outcome: "correct", producer: { commune: "Saint-Émilion" } });
    expect(match("Coutet", "region:bordeaux")).toMatchObject({ outcome: "ambiguous" });
  });

  it("distinguishes wrong appellation and unrecognised input", () => {
    expect(match("Lafon Rochet", "app:pauillac")).toMatchObject({ outcome: "wrong_appellation",
      producer: { name: "Château Lafon-Rochet" } });
    expect(match("Guigal", "app:pauillac")).toMatchObject({ outcome: "wrong_appellation" });
    expect(match("Domaine Imaginaire du Test", "app:pauillac")).toEqual({ outcome: "unrecognised" });
  });
});

describe("daily selection and rarity", () => {
  it("uses Paris dates and deterministic, distinct daily questions", () => {
    expect(parisDateKey(new Date("2026-11-30T23:00:00Z"))).toBe("2026-12-01");
    expect(challengeNumber("2026-12-01")).toBe(1);
    const state = emptyState();
    const first = generateDaily("2026-12-01", state, "test");
    expect(generateDaily("2026-12-01", state, "test")).toEqual(first);
    expect(first.questions).toHaveLength(7);
    const history = new Set<string>();
    for (let day = 0; day < 11; day++) {
      const challenge = generateDaily(shiftDate("2026-12-01", day), state, "test");
      for (const id of challenge.questions) {
        expect(history.has(id)).toBe(false);
        history.add(id);
      }
      state.challenges.push(challenge);
    }
  });

  it("scores up to 700 and applies the measured boundaries", () => {
    expect(MAX_SCORE).toBe(700);
    expect(7 * TIERS[5].points).toBe(700);
    expect([0.2, 0.08, 0.03, 0.01, 0].map(measuredTier)).toEqual([1, 2, 3, 4, 5]);
    const producer = catalog[0];
    const state = emptyState();
    const snapshot = buildSnapshot(state, "app:margaux", 100);
    expect(scoreProducer(producer, snapshot)).not.toHaveProperty("sharePct");
    expect(scoreProducer(producer, { ...snapshot, basis: "measured" })).toMatchObject({ points: 100, sharePct: 0 });
  });

  it("ignores an invalid historical override while still rejecting it on its own date", () => {
    const state = emptyState();
    const previousDate = "2026-12-01";
    const nextDate = "2026-12-02";
    const expected = generateDaily(nextDate, state, "test");
    const questions = generateDaily(previousDate, state, "test").questions;
    state.dailyOverrides.push({ date: previousDate, questions: [...questions.slice(0, 6), "app:unknown"] });
    expect(generateDaily(nextDate, state, "test")).toEqual(expected);
    expect(() => generateDaily(previousDate, state, "test")).toThrow("Invalid daily override for 2026-12-01");
  });

  it("scales title thresholds for shorter games", () => {
    expect(playerTitle(185, 200)).toBe("Le Sommelier");
    expect(playerTitle(186, 200)).toBe("Maître du Terroir");
  });

  it("measures only correct answers before the cutoff from unflagged sessions", () => {
    const state = emptyState();
    for (let index = 0; index < 53; index++) {
      state.submissions.push({ id: String(index), sessionId: String(index), questionId: "app:margaux",
        producerId: index < 10 ? "chateau-margaux" : "chateau-palmer", round: 1, answer: "Estate", points: 10,
        outcome: index === 50 ? "duplicate" : "correct", answeredAt: index === 51 ? 100 : 90 });
    }
    state.flags.push({ sessionId: "52", reason: "early_answer", count: 1, status: "pending" });
    expect(buildSnapshot(state, "app:margaux", 105, 100)).toMatchObject({
      basis: "measured", sampleSize: 50, shares: { "chateau-margaux": 15 / 70, "chateau-palmer": 45 / 70 },
    });
    state.submissions.shift();
    expect(buildSnapshot(state, "app:margaux", 105, 100)).toMatchObject({ basis: "estimated", sampleSize: 49 });
  });

  it.each([
    [0, "L'Apprenti"], [99, "L'Apprenti"], [100, "L'Amateur"], [249, "L'Amateur"],
    [250, "Le Connaisseur"], [399, "Le Connaisseur"], [400, "Le Collectionneur"],
    [549, "Le Collectionneur"], [550, "Le Sommelier"], [649, "Le Sommelier"],
    [650, "Maître du Terroir"], [700, "Maître du Terroir"],
  ] as const)("titles a score of %i", (score, title) => expect(playerTitle(score)).toBe(title));
});

