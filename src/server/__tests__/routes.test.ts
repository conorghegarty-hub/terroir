import "server-only";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as start } from "@/app/api/game/route";
import { POST as suggest } from "@/app/api/game/[id]/suggest/route";
import { POST as round } from "@/app/api/game/[id]/round/route";
import { POST as answer } from "@/app/api/game/[id]/answer/route";
import { POST as resume } from "@/app/api/game/[id]/resume/route";
import { GET as results } from "@/app/api/game/[id]/results/route";
import { GET as atlas } from "@/app/api/atlas/route";
import { GET as board } from "@/app/api/leaderboard/route";
import { POST as requestReview } from "@/app/api/review-request/route";
import { GET as admin, POST as adminUpdate } from "@/app/api/admin/[section]/route";
import { POST as login } from "@/app/api/admin/session/route";
import { POST as createRoom } from "@/app/api/rooms/route";
import { POST as joinRoom } from "@/app/api/rooms/[code]/join/route";
import { POST as startRoom } from "@/app/api/rooms/[code]/start/route";
import { GET as getRoom } from "@/app/api/rooms/[code]/route";
import { emptyState } from "../store/types";
import { loadCatalog } from "../catalog";
import type { StartGameResponse, RoundResponse, RoomState, ResultsResponse } from "@/lib/api-types";

const current = vi.hoisted(() => ({ state: {} as ReturnType<typeof emptyState> }));
vi.mock("../store", () => ({
  getStore: () => ({
    read: async () => structuredClone(current.state),
    transaction: async <T>(update: (state: typeof current.state) => T) => {
      const state = structuredClone(current.state);
      const result = update(state);
      current.state = state;
      return result;
    },
  }),
}));

const context = <T>(params: T) => ({ params: Promise.resolve(params) });
const cookie = (response: Response) => response.headers.get("set-cookie")!.split(";")[0];
function request(path: string, method = "GET", session?: string, value?: unknown) {
  return new Request("https://terroir.example/api/" + path, { method,
    headers: session ? { cookie: session } : undefined,
    body: value === undefined ? undefined : JSON.stringify(value) });
}

let now: number;
beforeEach(() => {
  current.state = emptyState();
  current.state.dailyOverrides.push({ date: "2026-12-01", questions: [
    "region:bordeaux", "app:margaux", "region:champagne", "app:pauillac",
    "app:cornas", "app:meursault", "app:arbois",
  ] });
  now = Date.parse("2026-12-01T10:00:00Z");
  vi.spyOn(Date, "now").mockImplementation(() => now);
  vi.stubEnv("ADMIN_PASSWORD", "editorial-test-password");
});

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

async function daily() {
  const response = await start(request("game", "POST", undefined, { mode: "daily" }));
  expect(response.status).toBe(200);
  expect(response.headers.get("set-cookie")).toContain("HttpOnly; SameSite=Lax");
  const game: StartGameResponse = await response.json();
  return { game, session: cookie(response), ctx: context({ id: game.sessionId }) };
}

describe("public route contract", () => {
  it("starts, serves geography only, rejects early, then judges the answer", async () => {
    const { game, session, ctx } = await daily();
    expect(game).toMatchObject({ mode: "daily", challengeNumber: 1, totalRounds: 7, readSec: 3, ranked: true });
    const res = await round(request("game/round", "POST", session), ctx);
    const served: RoundResponse = await res.json();
    expect(served).toMatchObject({ round: 1, totalScore: 0, question: { id: "region:bordeaux", name: "Bordeaux" } });
    expect(served.deadline - served.openAt).toBe(25_000);
    expect(JSON.stringify(served)).not.toContain("producer");
    const guess = { round: 1, answer: "Château Margaux" };
    const early = await answer(request("game/answer", "POST", session, guess), ctx);
    expect(await early.json()).toMatchObject({ outcome: "early", points: 0, finished: false });
    now = served.openAt + 2_500;
    const judged = await answer(request("game/answer", "POST", session, guess), ctx);
    expect(await judged.json()).toMatchObject({ outcome: "correct", producer: {
      name: "Château Margaux", type: "Château", verificationStatus: "editorial" },
      tier: { level: 1, points: 10 }, basis: "estimated", totalScore: 10, finished: false,
    });
    const resumed = await resume(request("game/resume", "POST", session), ctx);
    expect(await resumed.json()).toMatchObject({ resumeRound: 2, totalScore: 10 });
    const restarted = await start(request("game", "POST", session, { mode: "daily" }));
    expect(await restarted.json()).toMatchObject({
      sessionId: game.sessionId, ranked: true, resumeRound: 2, totalScore: 10,
    });
  });

  it("locks the atlas during daily and restricts unfinished results to the owner", async () => {
    const { session, ctx } = await daily();
    const locked = await atlas(request("atlas?type=Domaine", "GET", session));
    expect(locked.status).toBe(423);
    expect(await locked.json()).toEqual({ locked: true });
    expect((await results(request("game/results", "GET", session), ctx)).status).toBe(403);
    expect((await results(request("game/results"), ctx)).status).toBe(404);
    now += 600_000;
    const unlocked = await atlas(request("atlas?type=Domaine", "GET", session));
    expect(unlocked.status).toBe(200);
    expect(await unlocked.json()).toMatchObject({ producers: expect.arrayContaining([expect.objectContaining({ type: "Domaine" })]) });
  });

  it("returns finished reviews, share text, and a leaderboard entry", async () => {
    const { game, session, ctx } = await daily();
    const guesses = ["Château Fonbadet", "Château Ferrière", "Jérôme Prévost", "Château Pibran",
      "Domaine Franck Balthazar", "Domaine Jean-Philippe Fichet", "Domaine Lucien Aviet"];
    for (const [index, guess] of guesses.entries()) {
      const served: RoundResponse = await (await round(request("game/round", "POST", session), ctx)).json();
      now = served.openAt + 3_000;
      const res = await answer(request("game/answer", "POST", session, { round: index + 1, answer: guess }), ctx);
      expect(await res.json()).toMatchObject({ outcome: "correct", points: 100, finished: index === 6 });
    }
    const report: ResultsResponse = await (await results(request("game/results", "GET", session), ctx)).json();
    expect(report).toMatchObject({ sessionId: game.sessionId, totalScore: 700, title: "Maître du Terroir",
      rank: { position: 1, of: 1 }, shareText: "TERROIR No. 1 · 700/700\nV V V V V V V\nhttps://terroir.example/" });
    expect(report.review[0].producers).toHaveLength(40);
    expect(report.review[0].producers.every(item => item.name !== guesses[0])).toBe(true);
    expect(await (await board(request("leaderboard?date=2026-12-01", "GET", session))).json())
      .toMatchObject({ total: 1, entries: [{ isMe: true, score: 700 }] });
  });

  it("synchronises room sessions, waits for the other player and advances after answers or expiry", async () => {
    const created = await createRoom(request("rooms", "POST", undefined, { name: "Host" }));
    const host = cookie(created);
    const { code } = await created.json();
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    const ctx = context({ code });
    const joined = await joinRoom(request(`rooms/${code}/join`, "POST", undefined, { name: "Guest" }), ctx);
    const guest = cookie(joined);
    expect((await startRoom(request("rooms/start", "POST", guest), ctx)).status).toBe(403);
    expect((await startRoom(request("rooms/start", "POST", host), ctx)).status).toBe(200);
    const state = async (session: string): Promise<RoomState> => (await getRoom(request("rooms", "GET", session), ctx)).json();
    const a = context({ id: (await state(host)).mySessionId! });
    const b = context({ id: (await state(guest)).mySessionId! });
    const ra: RoundResponse = await (await round(request("game/round", "POST", host), a)).json();
    const rb: RoundResponse = await (await round(request("game/round", "POST", guest), b)).json();
    expect(ra).toEqual(rb);
    const guess = { round: 1, answer: "Domaine Imaginaire du Test" };
    now = ra.openAt + 3_000;
    await answer(request("game/answer", "POST", host, guess), a);
    const waiting = await round(request("game/round", "POST", host), a);
    expect(waiting.status).toBe(409);
    expect(await waiting.json()).toEqual({ error: "waiting" });
    await answer(request("game/answer", "POST", guest, guess), b);
    expect((await state(host)).round).toBe(2);
    const second: RoundResponse = await (await round(request("game/round", "POST", host), a)).json();
    now = second.deadline + 1_501;
    expect((await state(guest)).round).toBe(3);
    const late = await answer(request("game/answer", "POST", guest, { ...guess, round: 2 }), b);
    expect(await late.json()).toMatchObject({ outcome: "timeout", points: 0 });
    for (let index = 3; index <= 7; index++) {
      const current: RoundResponse = await (await round(request("game/round", "POST", host), a)).json();
      expect(current.round).toBe(index);
      now = current.openAt + 3_000;
      await answer(request("game/answer", "POST", guest, { ...guess, round: index }), b);
      now += 1_000;
      await answer(request("game/answer", "POST", host, { ...guess, round: index }), a);
      await state(host);
    }
    expect(await state(host)).toMatchObject({ status: "finished", round: 7, winner: { name: "Guest" } });
  });
});

describe("admin route authentication", () => {
  it("preserves relationship status and evidence through a general producer edit", async () => {
    const loggedIn = await login(request("admin/session", "POST", undefined, { password: "editorial-test-password" }));
    const session = cookie(loggedIn);
    const id = "chateau-margaux";
    const update = (fields: Record<string, unknown>) => adminUpdate(
      request("admin/producers", "POST", session, { id, ...fields }), context({ section: "producers" }),
    );
    expect((await update({ action: "relationship", appellationId: "margaux",
      status: "verified", sourceUrls: ["https://example.com/evidence", "https://example.com/archive"] })).status).toBe(200);
    const before = loadCatalog(current.state).find(item => item.id === id)!;
    expect(before.relationships[0]).toMatchObject({
      status: "verified", verifiedAt: expect.any(String),
      sourceUrls: ["https://example.com/evidence", "https://example.com/archive"],
    });
    expect((await update({ action: "edit", producer: {
      ...before, name: "Château Margaux Test", officialWebsite: "https://example.com/",
      verification: { status: "disputed", sourceUrl: "https://example.com/other", note: "Edited" },
      appellations: [], relationships: [],
    } })).status).toBe(200);
    expect(loadCatalog(current.state).find(item => item.id === id)).toMatchObject({
      name: "Château Margaux Test", officialWebsite: "https://example.com/", appellations: ["margaux"],
      relationships: before.relationships,
      verification: { ...before.verification, note: "Edited" },
    });
  });

  it("requires a signed admin cookie for reads and mutations", async () => {
    const ctx = context({ section: "flags" });
    expect((await admin(request("admin/flags"), ctx)).status).toBe(401);
    expect((await adminUpdate(request("admin/flags", "POST", undefined, {}), ctx)).status).toBe(401);
    expect((await login(request("admin/session", "POST", undefined, { password: "wrong" }))).status).toBe(401);
    const loggedIn = await login(request("admin/session", "POST", undefined, { password: "editorial-test-password" }));
    const session = cookie(loggedIn);
    expect((await admin(request("admin/flags", "GET", session + "x"), ctx)).status).toBe(401);
    expect(await (await admin(request("admin/flags", "GET", session), ctx)).json()).toEqual({ flags: [] });
    expect((await adminUpdate(request("admin/producers", "POST", session, {
      action: "add", producer: { name: "Test", commune: "Test", type: "domaine", estimatedTier: 3,
        verification: { status: "verified" }, aliases: [], appellations: ["margaux"], regionsOther: [] },
    }), context({ section: "producers" }))).status).toBe(400);
  });

  it("approves an alias without changing a daily score", async () => {
    const { game, session, ctx } = await daily();
    const served: RoundResponse = await (await round(request("game/round", "POST", session), ctx)).json();
    now = served.openAt + 3_000;
    const answerText = "Domaine Imaginaire du Test";
    expect(await (await answer(request("game/answer", "POST", session, { round: 1, answer: answerText }), ctx)).json())
      .toMatchObject({ outcome: "unrecognised", canRequestReview: true, points: 0 });
    const review = await requestReview(request("review-request", "POST", session, {
      sessionId: game.sessionId, round: 1, answer: answerText,
    }));
    expect(review.status).toBe(201);
    expect(current.state.reviewRequests[0]).toMatchObject({ questionId: "region:bordeaux", questionName: "Bordeaux",
      answer: current.state.submissions[0].answer, status: "pending", suggestedMatches: [],
      createdAt: new Date(now).toISOString() });
    const { id } = await review.json();
    expect(current.state.submissions[0].points).toBe(0);
    const loggedIn = await login(request("admin/session", "POST", undefined, { password: "editorial-test-password" }));
    const approved = await adminUpdate(request("admin/review", "POST", cookie(loggedIn), {
      action: "accept", id, producerId: "chateau-margaux",
    }), context({ section: "review" }));
    expect(approved.status).toBe(200);
    expect(current.state.submissions).toMatchObject([{ outcome: "unrecognised", points: 0 }]);
    expect(current.state.overlays).toContainEqual({ kind: "alias", id: "chateau-margaux", alias: current.state.submissions[0].answer });
  });
});


describe("suggestion endpoint", () => {
  it("enforces ownership, open-round timing, and a 30-request rolling limit", async () => {
    const { session, ctx } = await daily();
    const served: RoundResponse = await (await round(request("game/round", "POST", session), ctx)).json();
    const query = { round: 1, input: "Armand Rouseau" };
    const call = (guess = query, owner: string | null = session) =>
      suggest(request("game/suggest", "POST", owner ?? undefined, guess), ctx);
    expect((await call(query, null)).status).toBe(404);
    expect((await call()).status).toBe(409);
    now = served.openAt;
    expect((await call({ ...query, round: 2 })).status).toBe(409);
    const original = await call();
    expect(await original.json()).toEqual({ suggestions: ["Domaine Armand Rousseau"] });
    current.state.sessions[0].questions[0] = "app:chambertin";
    expect(await (await call()).json()).toEqual({ suggestions: ["Domaine Armand Rousseau"] });
    for (let i = 2; i < 30; i++) expect((await call()).status).toBe(200);
    expect((await call()).status).toBe(429);
    now += 10_000;
    expect((await call()).status).toBe(200);
    now = served.deadline;
    expect((await call()).status).toBe(409);
  });
});
