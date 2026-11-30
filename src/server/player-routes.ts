import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import type { AnswerOutcome, AnswerResponse, GameMode, RoomState, RoundResponse } from "@/lib/api-types";
import { suggest, allowSuggestions } from "./suggestions";
import { parisDateKey } from "./challenges";
import { REGIONS } from "./data/appellations";
import { GameService, takeToken, totalScore } from "./game";
import { body, evidenceUrl, HttpError, ipAddress, json, nameFrom, withPlayer } from "./http";
import { activeCompetitive, atlas, findSession, gameResults, leaderboard, playerResponse,
  publicQuestion, responseMs, reveal, startResponse, stats } from "./public-api";

type IdContext = { params: Promise<{ id: string }> };
type CodeContext = { params: Promise<{ code: string }> };
const modes: GameMode[] = ["daily", "practice", "regional", "expert", "room"];

function gameError(error: unknown): never {
  if (error instanceof Error) {
    const status = { "Unknown session": 404, "Unknown room": 404, "Player cannot start this room": 403,
      "Only the host can start this room": 403, "Round is not served": 409,
      "Round is not eligible for review": 409, "No playable questions for this mode": 400 }[error.message];
    if (status) throw new HttpError(status, error.message);
  }
  throw error;
}

export const startGame = (request: Request) => withPlayer(request, async (store, id) => {
  const { mode, region, roomCode, assisted } = await body(request);
  const match = REGIONS.find(item => item.id === region);
  if (!modes.includes(mode as GameMode) || (mode === "regional" && !match)
    || (mode === "room" && typeof roomCode !== "string")) throw new HttpError(400, "Invalid game mode or region");
  const session = await new GameService(store).start(id, mode as GameMode, {
    assisted: assisted === true, region: match?.id, roomCode: typeof roomCode === "string" ? roomCode.toUpperCase() : undefined,
  }).catch(gameError);
  return json(startResponse(session, session.resumed));
});

export const resumeGame = (request: Request, { params }: IdContext) => withPlayer(request, async (store, player) => {
  const { id } = await params;
  return json(startResponse(findSession(await store.read(), id, player), true));
});

export const serveRound = (request: Request, { params }: IdContext) => withPlayer(request, async (store, player) => {
  const now = Date.now();
  const ip = ipAddress(request);
  if (!takeToken(`round-player:${player}`, now)
    || (ip && !takeToken(`round-ip:${ip}`, now, 64, 48))) throw new HttpError(429, "Too many requests");
  const { id } = await params;
  const round = await new GameService(store).serve(id, player).catch(gameError);
  if (!round) {
    const session = findSession(await store.read(), id, player);
    throw new HttpError(409, session.finishedAt === undefined ? "waiting" : "Game is finished");
  }
  const response: RoundResponse = { round: round.round, question: publicQuestion(round.questionId, round.round),
    serverNow: Date.now(), servedAt: round.servedAt, openAt: round.openAt, deadline: round.deadline - 1_500,
    totalScore: round.totalScore };
  return json(response);
});

export const suggestProducer = (request: Request, { params }: IdContext) => withPlayer(request, async (store, player) => {
  const { round, input } = await body(request);
  if (typeof round !== "number" || !Number.isInteger(round) || round < 1 || round > 7
    || typeof input !== "string" || input.length > 200) throw new HttpError(400, "Invalid suggestion request");
  const state = await store.read();
  const session = findSession(state, (await params).id, player);
  const now = Date.now();
  const current = session.rounds.findIndex(item => !item.result);
  const active = session.rounds[current];
  if (session.finishedAt !== undefined || !active || current !== round - 1 || active.openAt === undefined
    || active.deadline === undefined || now < active.openAt || now >= active.deadline - 1_500 || active.pending) {
    throw new HttpError(409, "Round is closed");
  }
  if (!allowSuggestions(player, ipAddress(request), now)) throw new HttpError(429, "Too many requests");
  return json(suggest(state, session, input));
});

const messages: Record<AnswerOutcome, string> = {
  correct: "Correct.", wrong_appellation: "This producer does not make wine under this question’s scope.",
  unrecognised: "We could not recognise that producer.", duplicate: "Already named this game",
  timeout: "Time is up.", ambiguous: "Which producer did you mean?", early: "The round has not opened yet.",
  invalid: "Enter a producer name.",
};

export const judgeAnswer = (request: Request, { params }: IdContext) => withPlayer(request, async (store, player) => {
  const { id } = await params;
  const { round, answer, confirmProducerId } = await body(request);
  if (typeof round !== "number" || !Number.isInteger(round) || round < 1 || round > 7
    || typeof answer !== "string" || answer.length > 512
    || (confirmProducerId !== undefined && (typeof confirmProducerId !== "string" || confirmProducerId.length > 150))) {
    throw new HttpError(400, "Invalid answer");
  }
  const ip = ipAddress(request);
  if (!ip && !takeToken(`answer:${player}`, Date.now())) throw new HttpError(429, "Too many requests");
  const result = await new GameService(store).answer(id, player, { round, answer, confirmProducerId, ip }).catch(gameError);
  if (result.outcome === "rate_limited") throw new HttpError(429, "Too many requests");
  if (result.outcome === "invalid_confirmation") throw new HttpError(409, "Choose one of the offered producers");
  const judged = "producer" in result ? result : undefined;
  const response: AnswerResponse = { outcome: result.outcome, message: messages[result.outcome],
    points: result.points, totalScore: result.totalScore, finished: result.finished,
    ...(result.outcome === "ambiguous" && "candidates" in result ? { candidates: result.candidates } : {}),
    ...(["unrecognised", "wrong_appellation"].includes(result.outcome) ? { canRequestReview: true } : {}),
    ...(judged?.producer ? { producer: reveal(judged.producer) } : {}),
    ...(judged?.tier && judged.name ? { tier: { level: judged.tier, name: judged.name, points: judged.points },
      basis: judged.basis, sharePct: judged.basis === "measured" ? judged.sharePct : undefined,
      sampleSize: judged.sampleSize } : {}),
  };
  return json(response);
});

export const results = (request: Request, { params }: IdContext) => withPlayer(request, async (store, player) => {
  const state = await store.read();
  return json(gameResults(state, findSession(state, (await params).id, player), new URL(request.url).origin));
});

export const reviewRequest = (request: Request) => withPlayer(request, async (store, player) => {
  const { sessionId, round, answer, note, playerEvidence } = await body(request);
  if (typeof sessionId !== "string" || typeof round !== "number" || !Number.isInteger(round)
    || round < 1 || round > 7 || typeof answer !== "string" || answer.length > 512
    || (note !== undefined && (typeof note !== "string" || note.length > 500))) throw new HttpError(400, "Invalid review request");
  if (playerEvidence !== undefined && (!playerEvidence || typeof playerEvidence !== "object" || Array.isArray(playerEvidence))) {
    throw new HttpError(400, "Invalid evidence");
  }
  const evidence = playerEvidence as { text?: unknown; url?: unknown } | undefined;
  const text = evidence?.text ?? note;
  if (text !== undefined && (typeof text !== "string" || text.length > 500)) throw new HttpError(400, "Invalid evidence text");
  const url = evidence?.url ? evidenceUrl(evidence.url) : undefined;
  const review = await new GameService(store).requestReview(sessionId, player, round,
    text || url ? { text: text?.trim(), url } : undefined).catch(gameError);
  return json({ id: review.id }, 201);
});

export const getPlayer = (request: Request) => withPlayer(request, async (store, player) =>
  json(playerResponse(await store.read(), player)));

export const updatePlayer = (request: Request) => withPlayer(request, async (store, player) => {
  const input = await body(request);
  if (typeof input.displayName !== "string" && input.displayName !== null) throw new HttpError(400, "Invalid display name");
  const displayName = nameFrom(input.displayName);
  return json(await store.transaction(state => {
    const existing = state.players.find(item => item.id === player);
    if (existing) existing.displayName = displayName ?? undefined;
    else state.players.push({ id: player, displayName: displayName ?? undefined });
    return playerResponse(state, player);
  }));
});

export function assertDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))
    || new Date(date).toISOString().slice(0, 10) !== date) throw new HttpError(400, "Invalid date");
}

export const getLeaderboard = (request: Request) => withPlayer(request, async (store, player) => {
  const date = new URL(request.url).searchParams.get("date") ?? parisDateKey();
  assertDate(date);
  return json(leaderboard(await store.read(), date, player));
});

export const getAtlas = (request: Request) => withPlayer(request, async (store, player) => {
  const state = await store.read();
  return activeCompetitive(state, player) ? json({ locked: true }, 423)
    : json(atlas(state, new URL(request.url).searchParams));
});

export const getStats = (request: Request) => withPlayer(request, async (store, player) =>
  json(stats(await store.read(), player)));

const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const randomCode = () => Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join("");

export const createRoom = (request: Request) => withPlayer(request, async (store, player) => {
  const name = nameFrom((await body(request, true)).name);
  return json(await store.transaction(state => {
    let code = randomCode();
    while (state.rooms.some(room => room.code === code)) code = randomCode();
    state.rooms.push({ code, hostId: player, seed: randomUUID(), playerIds: [player],
      names: name ? { [player]: name } : {}, status: "lobby" });
    return { code };
  }));
});

export const joinRoom = (request: Request, { params }: CodeContext) => withPlayer(request, async (store, player) => {
  const name = nameFrom((await body(request, true)).name);
  const code = (await params).code.toUpperCase();
  return json(await store.transaction(state => {
    const room = state.rooms.find(item => item.code === code);
    if (!room) throw new HttpError(404, "Room not found");
    if (!room.playerIds.includes(player)) {
      if (room.status !== "lobby") throw new HttpError(409, "The room has already started");
      if (room.playerIds.length >= 32) throw new HttpError(409, "The room is full");
      room.playerIds.push(player);
    }
    if (name && room.status === "lobby") (room.names ??= {})[player] = name;
    return { code };
  }));
});

export const getRoom = (request: Request, { params }: CodeContext) => withPlayer(request, async (store, player) => {
  const code = (await params).code.toUpperCase();
  const { room, state } = await new GameService(store).advanceRoom(code, player).catch(gameError);
  const round = room.roundServedAt?.length ?? 0;
  const players = room.playerIds.map((playerId, index) => {
    const session = state.sessions.find(item => item.roomCode === code && item.playerId === playerId);
    return { playerId, name: room.names?.[playerId] ?? state.players.find(item => item.id === playerId)?.displayName
      ?? `Player ${index + 1}`, score: session ? totalScore(session) : 0,
      answeredCurrent: Boolean(session?.rounds[round - 1]?.result),
      totalResponseMs: session?.rounds.reduce((sum, item) => sum + (responseMs(item) ?? 0), 0) ?? 0,
      ...(playerId === player && session ? { sessionId: session.id } : {}),
    };
  });
  const winner = room.status === "finished" ? [...players].sort((a, b) =>
    b.score - a.score || a.totalResponseMs - b.totalResponseMs)[0] : undefined;
  const mySessionId = players.find(item => item.playerId === player)?.sessionId;
  const response: RoomState = { code, status: room.status, hostPlayerId: room.hostId, isHost: room.hostId === player,
    mode: "room", round, totalRounds: room.questions?.length ?? 7, players, mySessionId,
    winner: winner ? { playerId: winner.playerId, name: winner.name } : null };
  return json(response);
});

export const startRoom = (request: Request, { params }: CodeContext) => withPlayer(request, async (store, player) => {
  const code = (await params).code.toUpperCase();
  await new GameService(store).startRoom(code, player).catch(gameError);
  return json({ code });
});

