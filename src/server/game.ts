import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { ensureDaily, generateChallenge, parisDateKey, shiftDate, STANDARD_TIME_LIMIT_SEC, type Challenge, type Mode } from "./challenges";
import type { RegionId } from "./data/appellations";
import { readEnv } from "./env";
import { matcherFor, type MatchResult } from "./matcher";
import { getQuestion, isEligible, ROUND_LABELS } from "./questions";
import { latestSnapshot, playerTitle, scoreProducer, type RaritySnapshot } from "./rarity";
import type { Flag, Store, StoreState } from "./store/types";

type Ambiguous = Extract<MatchResult, { outcome: "ambiguous" }>;
export type FinalOutcome = "correct" | "wrong_appellation" | "unrecognised" | "invalid" | "timeout" | "duplicate";
type FinalResult = { outcome: FinalOutcome; points: number; message?: string; sampleSize?: number }
  & Partial<Pick<Extract<MatchResult, { producer: unknown }>, "producer" | "matchedVia">>
  & Partial<Omit<ReturnType<typeof scoreProducer>, "points">>;

export interface RoundState {
  servedAt?: number;
  openAt?: number;
  deadline?: number;
  answer?: string;
  pending?: { answer: string; match: Ambiguous };
  result?: FinalResult;
  points: number;
  answeredAt?: number;
  snapshot?: RaritySnapshot;
}
export interface GameSession {
  id: string;
  playerId: string;
  mode: Mode;
  challengeId: string;
  challengeDate?: string;
  scoredDaily: boolean;
  assisted?: boolean;
  roomCode?: string;
  timeLimitSec: number;
  questions: string[];
  rounds: RoundState[];
  createdAt: number;
  finishedAt?: number;
  completionIp?: string;
}

export function signPlayerId(id: string, secret = readEnv().sessionSecret): string {
  return `${id}.${createHmac("sha256", secret).update(id).digest("hex")}`;
}

export function readPlayerId(cookie: string, secret = readEnv().sessionSecret): string | undefined {
  const id = cookie.split(".")[0];
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)) return;
  const actual = Buffer.from(cookie);
  const expected = Buffer.from(signPlayerId(id, secret));
  if (actual.length === expected.length && timingSafeEqual(actual, expected)) return id;
}

export const totalScore = (session: GameSession) => session.rounds.reduce((total, round) => total + round.points, 0);

function ownedSession(state: StoreState, sessionId: string, playerId: string): GameSession {
  const session = state.sessions.find(item => item.id === sessionId && item.playerId === playerId);
  if (!session) throw new Error("Unknown session");
  return session;
}

function addFlag(state: StoreState, sessionId: string, reason: Flag["reason"]) {
  const current = state.flags.find(item => item.sessionId === sessionId && item.reason === reason);
  if (current) {
    current.count++;
    if (current.status === "cleared") current.status = "pending";
  } else state.flags.push({ sessionId, reason, count: 1, status: "pending" });
}

function finishIfComplete(state: StoreState, session: GameSession, now: number, ip?: string) {
  if (session.finishedAt !== undefined) return;
  if (session.rounds.some(round => !round.result)) return;
  session.finishedAt = now;
  const times = session.rounds.filter(round => round.result?.outcome === "correct")
    .map(round => round.answeredAt! - round.openAt!).sort((a, b) => a - b);
  const middle = Math.floor(times.length / 2);
  const median = times.length % 2 ? times[middle] : (times[middle - 1] + times[middle]) / 2;
  if (times.length >= 5 && median < 2_000) addFlag(state, session.id, "fast_answers");
  if (session.mode !== "daily" || !ip) return;
  session.completionIp = ip;
  const completions = state.sessions.filter(other => other.mode === "daily" && other.completionIp === ip
    && other.finishedAt !== undefined && parisDateKey(other.finishedAt) === parisDateKey(now));
  if (completions.length > 5) {
    for (const other of completions) addFlag(state, other.id, "ip_completions");
  }
}

function recordResult(state: StoreState, session: GameSession, index: number, answer: string,
  result: FinalResult, now: number, ip?: string) {
  const round = session.rounds[index];
  delete round.pending;
  Object.assign(round, { answer, result, points: result.points, answeredAt: now });
  state.submissions.push({ id: randomUUID(), sessionId: session.id, questionId: session.questions[index],
    round: index + 1, answer, producerId: result.producer?.id, challengeDate: session.challengeDate,
    points: result.points, outcome: result.outcome, answeredAt: now, matchedVia: result.matchedVia });
  finishIfComplete(state, session, now, ip);
}

function setTiming(round: RoundState, servedAt: number, timeLimitSec: number) {
  round.servedAt = servedAt;
  round.openAt = servedAt + 3_000;
  round.deadline = roundDeadline(servedAt, timeLimitSec);
}

const roundDeadline = (servedAt: number, timeLimitSec: number) => servedAt + timeLimitSec * 1_000 + 4_500;

function createSession(playerId: string, challenge: Challenge, now: number, scoredDaily: boolean, roomCode?: string): GameSession {
  return {
    id: randomUUID(), playerId, mode: challenge.mode, challengeId: challenge.id, challengeDate: challenge.date,
    scoredDaily, roomCode, questions: challenge.questions, timeLimitSec: challenge.timeLimitSec,
    rounds: challenge.questions.map(() => ({ points: 0 })), createdAt: now,
  };
}

export function playerStats(state: StoreState, playerId: string, now = Date.now()) {
  const games = state.sessions.filter(session => session.playerId === playerId && session.finishedAt !== undefined);
  const daily = games.filter(session => session.mode === "daily" && session.challengeDate);
  const dates = new Set(daily.map(session => session.challengeDate!));
  let date = parisDateKey(now);
  if (!dates.has(date)) date = shiftDate(date, -1);
  let streak = 0;
  while (dates.has(date)) {
    streak++;
    date = shiftDate(date, -1);
  }
  const scored = daily.filter(session => session.scoredDaily);
  const personalBest = scored.length ? Math.max(...scored.map(totalScore)) : null;
  return { games: games.length, streak, personalBest };
}

const buckets = new Map<string, { tokens: number; time: number }>();
export function takeToken(ip: string, now: number, capacity = 12, refillPerSecond = 1): boolean {
  if (buckets.size >= 1_000) {
    for (const [key, value] of buckets) {
      if (now - value.time >= 60_000) buckets.delete(key);
    }
  }
  const bucket = buckets.get(ip) ?? { tokens: capacity, time: now };
  bucket.tokens = Math.min(capacity, bucket.tokens + Math.max(0, now - bucket.time) * refillPerSecond / 1_000);
  bucket.time = now;
  buckets.set(ip, bucket);
  if (bucket.tokens < 1) return false;
  bucket.tokens--;
  return true;
}

function advanceRoomState(state: StoreState, code: string, now: number) {
  const room = state.rooms.find(item => item.code === code);
  const schedule = room?.roundServedAt;
  if (!room || room.status !== "playing" || !schedule?.length || !room.questions) return;
  const index = schedule.length - 1;
  const sessions = state.sessions.filter(session => session.roomCode === code);
  const expired = now > roundDeadline(schedule[index], STANDARD_TIME_LIMIT_SEC);
  if (!expired && !room.playerIds.every(id =>
    sessions.some(session => session.playerId === id && session.rounds[index].result))) return;
  for (const session of sessions) {
    const round = session.rounds[index];
    if (round.result) continue;
    setTiming(round, schedule[index], session.timeLimitSec);
    round.snapshot = latestSnapshot(state, session.questions[index], now);
    recordResult(state, session, index, "", { outcome: "timeout", points: 0 },
      roundDeadline(schedule[index], session.timeLimitSec));
  }
  if (index + 1 === room.questions.length) room.status = "finished";
  else {
    schedule.push(now);
    for (const session of sessions) setTiming(session.rounds[index + 1], now, session.timeLimitSec);
  }
}

export class GameService {
  constructor(private readonly store: Store, private readonly clock = Date.now) {}

  start(playerId: string, mode: Mode, options: { region?: RegionId; roomCode?: string; assisted?: boolean } = {}):
    Promise<GameSession & { resumed?: true }> {
    const now = this.clock();
    readEnv();
    return this.store.transaction(state => {
      const room = mode === "room" ? state.rooms.find(item => item.code === options.roomCode) : undefined;
      if (mode === "room" && (room?.status !== "playing" || !room.playerIds.includes(playerId))) {
        throw new Error("Player cannot start this room");
      }
      const existing = room && state.sessions.find(item => item.roomCode === room.code && item.playerId === playerId);
      if (existing) return existing;
      const date = parisDateKey(now);
      const rankedAttempt = mode === "daily" && state.sessions.find(item =>
        item.playerId === playerId && item.scoredDaily && item.challengeDate === date);
      if (rankedAttempt && rankedAttempt.finishedAt === undefined) return { ...rankedAttempt, resumed: true as const };
      const challenge = mode === "daily"
        ? ensureDaily(state, date, now)
        : generateChallenge(state, mode, options);
      const scoredDaily = mode === "daily" && !rankedAttempt;
      if (!state.players.some(player => player.id === playerId)) state.players.push({ id: playerId });
      const session = createSession(playerId, challenge, now, scoredDaily, room?.code);
      session.assisted = mode === "practice" && options.assisted === true;
      if (room) {
        if (!room.roundServedAt?.length) room.roundServedAt = [now];
        for (const [index, servedAt] of room.roundServedAt.entries()) {
          setTiming(session.rounds[index], servedAt, session.timeLimitSec);
          if (index < room.roundServedAt.length - 1) {
            recordResult(state, session, index, "", { outcome: "timeout", points: 0 }, now);
          }
        }
      }
      state.sessions.push(session);
      return session;
    });
  }

  serve(sessionId: string, playerId: string) {
    const now = this.clock();
    return this.store.transaction(state => {
      const session = ownedSession(state, sessionId, playerId);
      if (session.roomCode) advanceRoomState(state, session.roomCode, now);
      const index = session.rounds.findIndex(round => !round.result);
      if (index < 0) return null;
      const round = session.rounds[index];
      if (round.servedAt === undefined) {
        const room = session.roomCode && state.rooms.find(item => item.code === session.roomCode);
        const sharedTime = room ? room.roundServedAt?.[index] : undefined;
        if (room && sharedTime === undefined) return null;
        setTiming(round, sharedTime ?? now, session.timeLimitSec);
      }
      const { country, appellationName, regionName, subregion, scope, lat, lon } = getQuestion(session.questions[index]);
      return { round: index + 1, questionId: session.questions[index], totalScore: totalScore(session),
        servedAt: round.servedAt!, openAt: round.openAt!, deadline: round.deadline!,
        question: { round: index + 1, country, appellationName, regionName, subregion, scope, lat, lon,
          difficultyLabel: ROUND_LABELS[index], timeLimitSec: session.timeLimitSec } };
    });
  }

  answer(sessionId: string, playerId: string, input: {
    round: number; answer: string; confirmProducerId?: string; ip?: string;
  }) {
    const now = this.clock();
    return this.store.transaction(state => {
      const session = ownedSession(state, sessionId, playerId);
      const index = input.round - 1;
      const round = session.rounds[index];
      const respond = <T>(result: T) => ({ ...result, totalScore: totalScore(session), finished: session.finishedAt !== undefined });
      if (input.ip && !takeToken(input.ip, now)) return respond({ outcome: "rate_limited" as const, points: 0 });
      if (round?.result) return respond(round.result);
      if (index !== session.rounds.findIndex(item => !item.result) || round?.openAt === undefined
        || round.deadline === undefined) throw new Error("Round is not served");
      if (now < round.openAt) {
        addFlag(state, session.id, "early_answer");
        return respond({ outcome: "early" as const, points: 0 });
      }

      const questionId = session.questions[index];
      const snapshot = session.challengeDate
        ? state.snapshots.find(item => item.challengeDate === session.challengeDate && item.value.questionId === questionId)?.value
        : latestSnapshot(state, questionId, now);
      if (!snapshot) throw new Error("Missing daily rarity snapshot");
      let answer = input.answer.slice(0, 512);
      let result: FinalResult = { outcome: "timeout", points: 0 };
      if (now <= round.deadline && !(round.pending && !input.confirmProducerId && now >= round.deadline - 1_500)) {
        const matcher = matcherFor(state);
        let matched: MatchResult;
        if (round.pending || input.confirmProducerId) {
          const pending = round.pending;
          const producer = pending?.match.candidates.some(candidate => candidate.id === input.confirmProducerId)
            ? matcher.getProducer(input.confirmProducerId!) : undefined;
          if (!pending || !producer) return respond({ outcome: "invalid_confirmation" as const, points: 0 });
          answer = pending.answer;
          matched = { outcome: isEligible(producer, getQuestion(questionId)) ? "correct" : "wrong_appellation",
            producer, matchedVia: pending.match.matchedVia };
        } else matched = matcher(answer, questionId);

        if (matched.outcome === "ambiguous") {
          round.pending = { match: matched, answer };
          return respond({ ...matched, points: 0 });
        }
        result = { ...matched, points: 0 };
        if (matched.outcome === "correct") {
          if (session.rounds.some(item => item.points > 0 && item.result?.producer?.id === matched.producer.id)) {
            result = { ...matched, outcome: "duplicate", points: 0, message: "Already named this game" };
          } else {
            result = { ...matched, ...scoreProducer(matched.producer, snapshot, session.mode === "daily"),
              sampleSize: snapshot.sampleSize };
          }
        }
      }
      if (!session.challengeDate) round.snapshot = snapshot;
      recordResult(state, session, index, answer, result, now, input.ip);
      return respond(result);
    });
  }

  startRoom(code: string, playerId: string) {
    return this.store.transaction(state => {
      const room = state.rooms.find(item => item.code === code);
      if (!room || room.hostId !== playerId) throw new Error("Only the host can start this room");
      if (room.status !== "lobby") return;
      const challenge = generateChallenge(state, "room", { roomCode: code });
      const now = this.clock();
      room.status = "playing";
      room.roundServedAt = [now];
      for (const id of room.playerIds) {
        const session = createSession(id, challenge, now, false, code);
        setTiming(session.rounds[0], now, session.timeLimitSec);
        state.sessions.push(session);
      }
    });
  }

  advanceRoom(roomCode: string, playerId: string) {
    const now = this.clock();
    return this.store.transaction(state => {
      const room = state.rooms.find(item => item.code === roomCode);
      if (!room) throw new Error("Unknown room");
      if (room.playerIds.includes(playerId)) advanceRoomState(state, roomCode, now);
      return { room, state };
    });
  }

  async results(sessionId: string, playerId: string) {
    const state = await this.store.read();
    const session = ownedSession(state, sessionId, playerId);
    if (session.finishedAt === undefined) throw new Error("Game is unfinished");
    const score = totalScore(session);
    return { score, title: playerTitle(score, session.rounds.length * 100), rounds: session.rounds, scoredDaily: session.scoredDaily,
      ...playerStats(state, playerId, this.clock()) };
  }

  requestReview(sessionId: string, playerId: string, round: number, playerEvidence?: { text?: string; url?: string }) {
    return this.store.transaction(state => {
      ownedSession(state, sessionId, playerId);
      const submission = state.submissions.find(item => item.sessionId === sessionId && item.round === round);
      if (!submission || !["unrecognised", "wrong_appellation"].includes(submission.outcome)) throw new Error("Round is not eligible for review");
      const existing = state.reviewRequests.find(request => request.submissionId === submission.id);
      if (existing) return existing;
      const request = { id: randomUUID(), submissionId: submission.id,
        answer: submission.answer, questionId: submission.questionId,
        questionName: getQuestion(submission.questionId).appellationName,
        createdAt: new Date(this.clock()).toISOString(), playerEvidence,
        suggestedMatches: matcherFor(state).identify(submission.answer).candidates.slice(0, 3).map(item => item.producer.name),
        status: "pending" as const };
      state.reviewRequests.push(request);
      return request;
    });
  }
}

