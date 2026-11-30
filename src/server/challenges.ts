import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { loadCatalog } from "./catalog";
import type { RegionId } from "./data/appellations";
import { readEnv } from "./env";
import { eligibleProducers, getQuestion, playableQuestions, type Question } from "./questions";
import { buildSnapshot } from "./rarity";
import type { StoreState } from "./store/types";

export type Mode = "daily" | "practice" | "regional" | "expert" | "room";
export const DAILY_COUNTRIES = ["France"];
export const STANDARD_TIME_LIMIT_SEC = 25;
export interface Challenge {
  id: string;
  mode: Mode;
  questions: string[];
  timeLimitSec: number;
  date?: string;
  number?: number;
}

const DAY = 86_400_000;
const LAUNCH = "2026-12-01";
const paris = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris",
  year: "numeric", month: "2-digit", day: "2-digit" });
export const parisDateKey = (time: number | Date = Date.now()) => paris.format(time);
export const challengeNumber = (date: string) => (Date.parse(date) - Date.parse(LAUNCH)) / DAY + 1;
export const shiftDate = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

function startOfParisDay(date: string): number {
  let low = Date.parse(date) - DAY;
  let high = Date.parse(date) + DAY;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (parisDateKey(middle) < date) low = middle + 1;
    else high = middle;
  }
  return low;
}

function randomSource(seed: string, secret: string) {
  let counter = 0;
  return () => createHmac("sha256", secret).update(JSON.stringify([seed, counter++]))
    .digest().readUInt32BE(0) / 2 ** 32;
}

interface Selection {
  questions: Question[];
  random: () => number;
  recent?: Map<string, string>;
  expert?: boolean;
}

function pickRounds({ questions, random, recent = new Map(), expert }: Selection): string[] {
  if (!questions.length) throw new Error("No playable questions for this mode");
  const picked = new Set<string>();
  const regions = new Set<RegionId>();
  for (let round = 1; round <= Math.min(7, questions.length); round++) {
    const difficulty = expert ? Math.max(5, round) : round;
    const remaining = questions.filter(question => !picked.has(question.id));
    const fresh = remaining.filter(question => !recent.has(question.id));
    const oldest = remaining.map(question => recent.get(question.id) ?? "").sort()[0];
    const available = fresh.length ? fresh : remaining.filter(question => recent.get(question.id) === oldest);
    const byDifficulty = available.map(question => ({
      question, gap: Math.abs(question.difficulty - difficulty),
      reusedRegion: Number(regions.has(question.region)),
    }));
    const bestGap = Math.min(...byDifficulty.map(item => item.gap));
    const nearest = byDifficulty.filter(item => item.gap === bestGap);
    const unusedRegions = nearest.filter(item => !item.reusedRegion);
    const choices = unusedRegions.length ? unusedRegions : nearest;
    const { question } = choices[Math.floor(random() * choices.length)];
    picked.add(question.id);
    regions.add(question.region);
  }
  return [...picked];
}

function dailyQuestions(state: StoreState, date: string, playable: Question[], secret: string): string[] {
  if (playable.length < 7) throw new Error("Daily challenges require seven playable questions");
  const saved = new Map(state.challenges.map(challenge => [challenge.date, challenge.questions]));
  const overrides = new Map(state.dailyOverrides.map(override => [override.date, override.questions]));
  const allowed = new Set(playable.map(question => question.id));
  const window: { date: string; questions: string[] }[] = [];
  let result: string[] = [];
  for (let day = date < LAUNCH ? date : LAUNCH; day <= date; day = shiftDate(day, 1)) {
    if (window.length > 14) window.shift();
    const recent = new Map(window.flatMap(item => item.questions.map(id => [id, item.date] as const)));
    let override = overrides.get(day);
    const frozen = saved.get(day);
    if (!frozen && override && (override.length !== 7 || new Set(override).size !== 7
      || override.some(id => !allowed.has(id)))) {
      if (day === date) throw new Error(`Invalid daily override for ${day}`);
      override = undefined;
    }
    result = frozen ?? override ?? pickRounds({
      questions: playable, random: randomSource(`daily:${day}`, secret), recent,
    });
    window.push({ date: day, questions: result });
  }
  return result;
}

export function generateDaily(date: string, state: StoreState, secret = readEnv().challengeSecret): Challenge {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))
    || shiftDate(date, 0) !== date) throw new Error("Invalid challenge date");
  return state.challenges.find(challenge => challenge.date === date) ?? {
    id: `daily:${date}`, mode: "daily", date, number: challengeNumber(date), timeLimitSec: STANDARD_TIME_LIMIT_SEC,
    questions: dailyQuestions(state, date, playableQuestions(loadCatalog(state)).filter(question => DAILY_COUNTRIES.includes(question.country)), secret),
  };
}

export function ensureDaily(state: StoreState, date: string, now: number): Challenge {
  const challenge = generateDaily(date, state);
  if (state.challenges.some(item => item.id === challenge.id)) return challenge;
  state.challenges.push(challenge);
  const before = startOfParisDay(date);
  const catalog = loadCatalog(state);
  for (const questionId of challenge.questions) {
    const value = buildSnapshot(state, questionId, now, before);
    value.estimatedTiers = Object.fromEntries(eligibleProducers(getQuestion(questionId), catalog)
      .map(producer => [producer.id, producer.estimatedTier]));
    state.snapshots.push({ challengeDate: date, value });
  }
  return challenge;
}

export function generateChallenge(state: StoreState, mode: Exclude<Mode, "daily">, options: {
  region?: RegionId;
  roomCode?: string;
  seed?: string;
} = {}): Challenge {
  const { region, roomCode, seed } = options;
  const room = state.rooms.find(item => item.code === roomCode);
  if (mode === "regional" && !region) throw new Error("A region is required");
  if (mode === "room" && !room) throw new Error("Unknown room");
  const random = randomSource(`${mode}:${room?.seed ?? seed ?? randomUUID()}`, readEnv().challengeSecret);
  const questions = playableQuestions(loadCatalog(state)).filter(question =>
    (mode !== "regional" || question.region === region) && (mode !== "expert" || question.difficulty >= 5));
  const ids = mode === "room" && room?.questions
    ? room.questions
    : pickRounds({ questions, random, expert: mode === "expert" });
  if (mode === "regional") ids.sort((a, b) => getQuestion(a).difficulty - getQuestion(b).difficulty);
  if (mode === "room" && room && !room.questions) room.questions = ids;
  return { id: room && mode === "room" ? `room:${room.code}` : randomUUID(), mode,
    questions: [...ids], timeLimitSec: mode === "expert" ? 15 : STANDARD_TIME_LIMIT_SEC };
}

