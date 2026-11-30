import "server-only";
import type {
  AtlasResponse, GeoResponse, LeaderboardResponse, PlayerResponse, PublicQuestion, ResultsResponse,
  RevealedProducer, StartGameResponse, StatsResponse,
} from "@/lib/api-types";
import { loadCatalog, producerDescription, publicAppellationIds, type Producer } from "./catalog";
import { challengeNumber, parisDateKey } from "./challenges";
import { APPELLATIONS, REGIONS } from "./data/appellations";
import { playerStats, totalScore, type GameSession, type RoundState } from "./game";
import { HttpError } from "./http";
import { normalize } from "./matcher";
import { eligibleProducers, getQuestion, QUESTIONS, ROUND_LABELS } from "./questions";
import { buildSnapshot, playerTitle, scoreProducer } from "./rarity";
import type { StoreState } from "./store";

export const TYPE_LABELS = {
  domaine: "Domaine", chateau: "Château", maison: "Maison",
  cooperative: "Cooperative", grower: "Grower", estate: "Estate",
} as const;
const appNames = new Map(APPELLATIONS.map(item => [item.id, item.name]));
const regionNames = new Map(REGIONS.map(item => [item.id, item.name]));
const byName = (a: Producer, b: Producer) => a.name.localeCompare(b.name, "fr") || a.commune.localeCompare(b.commune, "fr");
export const responseMs = (round: RoundState) => round.answeredAt === undefined || round.openAt === undefined ? null
  : Math.max(0, Math.min(round.answeredAt, round.deadline ?? Infinity) - round.openAt);
export const correctCount = (session: GameSession) => session.rounds.filter(round => round.result?.outcome === "correct").length;
const tierLevel = (round: RoundState) => round.result?.tier ?? null;

export function reveal(producer: Producer, catalogEntry = producer): RevealedProducer {
  return { country: producer.country ?? "France", officialWebsite: producer.officialWebsite, id: producer.id, name: producer.name, commune: producer.commune, regionName: producer.region ? regionNames.get(producer.region)! : producer.country ?? "",
    appellationNames: publicAppellationIds(catalogEntry).map(id => appNames.get(id)!),
    type: TYPE_LABELS[producer.type], description: producerDescription({ ...catalogEntry, commune: producer.commune }),
    verificationStatus: catalogEntry.verification.status, sourceUrl: catalogEntry.verification.sourceUrl };
}

export function publicQuestion(id: string, round: number): PublicQuestion {
  const { country, kind, appellationName, regionName, subregion, scope, difficulty, lat, lon } = getQuestion(id);
  return { id, country, kind, name: appellationName, regionName, subregion, scope, difficulty,
    roundLabel: ROUND_LABELS[round - 1], lat, lon };
}

export function findSession(state: StoreState, id: string, player: string): GameSession {
  const session = state.sessions.find(item => item.id === id && item.playerId === player);
  if (!session) throw new HttpError(404, "Session not found");
  return session;
}

export function startResponse(session: GameSession, resume = false): StartGameResponse {
  const next = session.rounds.findIndex(round => !round.result);
  return { sessionId: session.id, mode: session.mode, totalRounds: session.rounds.length,
    timeLimitSec: session.timeLimitSec, assisted: session.assisted, readSec: 3, ranked: session.scoredDaily, totalScore: totalScore(session),
    ...(session.challengeDate ? { challengeNumber: challengeNumber(session.challengeDate) } : {}),
    ...(resume && next >= 0 ? { resumeRound: next + 1 } : {}) };
}

export function activeCompetitive(state: StoreState, id: string, now = Date.now()): string | null {
  return state.sessions.filter(session => session.playerId === id && session.finishedAt === undefined
    && (session.mode === "daily" || session.mode === "room") && now - session.createdAt < 600_000)
    .sort((a, b) => b.createdAt - a.createdAt)[0]?.id ?? null;
}

export function playerResponse(state: StoreState, playerId: string, now = Date.now()): PlayerResponse {
  const { games, personalBest, streak } = playerStats(state, playerId, now);
  const history = state.sessions.filter(item => item.playerId === playerId && item.scoredDaily
    && item.challengeDate && item.finishedAt !== undefined).map(item => ({
    dateKey: item.challengeDate!, challengeNumber: challengeNumber(item.challengeDate!), score: totalScore(item),
  })).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  const date = parisDateKey(now);
  const todayScore = history.find(item => item.dateKey === date)?.score ?? null;
  return { playerId, displayName: state.players.find(item => item.id === playerId)?.displayName ?? null,
    personalBest, streak, gamesPlayed: games, dailyPlayedToday: todayScore !== null, todayScore,
    activeCompetitiveSession: activeCompetitive(state, playerId, now), history };
}

function rankedDaily(state: StoreState, date: string) {
  const flagged = new Set(state.flags.filter(flag => flag.status !== "cleared").map(flag => flag.sessionId));
  return state.sessions.filter(session => session.scoredDaily && session.challengeDate === date
    && session.finishedAt !== undefined && !flagged.has(session.id))
    .sort((a, b) => totalScore(b) - totalScore(a) || a.finishedAt! - b.finishedAt! || a.id.localeCompare(b.id));
}

export function leaderboard(state: StoreState, date: string, playerId: string): LeaderboardResponse {
  const ranked = rankedDaily(state, date);
  return { dateKey: date, challengeNumber: challengeNumber(date), total: ranked.length,
    entries: ranked.slice(0, 100).map((session, index) => ({
      position: index + 1,
      displayName: state.players.find(player => player.id === session.playerId)?.displayName ?? "Anonymous",
      score: totalScore(session), correctCount: correctCount(session), tiers: session.rounds.map(tierLevel),
      isMe: session.playerId === playerId,
    })) };
}

export function gameResults(state: StoreState, session: GameSession, origin: string): ResultsResponse {
  if (session.finishedAt === undefined) throw new HttpError(403, "Game is unfinished");
  const catalog = loadCatalog(state);
  const producersById = new Map(catalog.map(producer => [producer.id, producer]));
  const { personalBest, streak } = playerStats(state, session.playerId);
  const score = totalScore(session);
  const maxScore = session.rounds.length * 100;
  const dateKey = session.challengeDate;
  const number = dateKey ? challengeNumber(dateKey) : undefined;
  const ranking = dateKey ? rankedDaily(state, dateKey) : [];
  const position = ranking.findIndex(item => item.id === session.id) + 1;
  const rounds = session.rounds.map((round, index) => ({
    round: index + 1, question: publicQuestion(session.questions[index], index + 1), answer: round.answer || null,
    outcome: round.result!.outcome, ...(round.result?.producer
      ? { producer: reveal(round.result.producer, producersById.get(round.result.producer.id)) } : {}),
    tierLevel: tierLevel(round), points: round.points, responseMs: responseMs(round), basis: round.result?.basis,
  }));
  const rare = rounds.filter(round => round.tierLevel && round.producer)
    .sort((a, b) => b.tierLevel! - a.tierLevel!)[0];
  const review = rounds.map(({ question, producer, round }) => {
    const stored = session.rounds[round - 1];
    const snapshot = (dateKey ? state.snapshots.find(item => item.challengeDate === dateKey
      && item.value.questionId === question.id)?.value : stored.snapshot)
      ?? buildSnapshot(state, question.id, stored.answeredAt ?? session.finishedAt!);
    const others = eligibleProducers(getQuestion(question.id), catalog).filter(item => item.id !== producer?.id).sort(byName);
    return { questionId: question.id, questionName: question.name, total: others.length,
      producers: others.slice(0, 40).map(item => ({
        name: item.name, commune: item.commune, tierLevel: scoreProducer(item, snapshot, session.mode === "daily").tier,
      })) };
  });
  const symbols = ["·", "I", "II", "III", "IV", "V"];
  return { sessionId: session.id, mode: session.mode, ranked: session.scoredDaily, challengeNumber: number, dateKey,
    totalScore: score, correctCount: correctCount(session), title: playerTitle(score, maxScore),
    ...(rare ? { rarest: { round: rare.round, producerName: rare.producer!.name, tierLevel: rare.tierLevel! } } : {}),
    rounds, rank: position ? { position, of: ranking.length } : null, personalBest, streak, review,
    shareText: `TERROIR${number === undefined ? "" : ` No. ${number}`} · ${score}/${maxScore}\n${rounds.map(round =>
      symbols[round.points > 0 ? round.tierLevel ?? 0 : 0]).join(" ")}\n${origin}/`,
  };
}

export function geo(): GeoResponse {
  return { regions: REGIONS.map(({ id, name, frenchName, country, lat, lon }) => ({ id, name, frenchName, country: country ?? "France", lat, lon })),
    appellations: APPELLATIONS.map(({ id, name, region, subregion, lat, lon, difficulty }) =>
      ({ id, name, region, subregion, lat, lon, difficulty })) };
}

export function atlas(state: StoreState, query: URLSearchParams): AtlasResponse {
  const q = normalize(query.get("q") ?? "");
  const region = query.get("region");
  const app = query.get("appellation");
  const type = query.get("type");
  const country = query.get("country");
  const matching = loadCatalog(state).filter(producer => !producer.pending && (!country || producer.country === country) && (!region || producer.region === region)
    && (!app || publicAppellationIds(producer).includes(app)) && (!type || TYPE_LABELS[producer.type] === type)
    && (!q || [producer.name, producer.commune, ...producer.aliases].some(value => normalize(value).includes(q))))
    .sort(byName);
  return { total: matching.length, producers: matching.slice(0, 200).map(producer => ({
    ...reveal(producer), appellationIds: publicAppellationIds(producer), region: producer.region!,
  })) };
}

export function stats(state: StoreState, playerId: string, now = Date.now()): StatsResponse {
  const catalog = loadCatalog(state).filter(item => !item.pending);
  const games = state.sessions.filter(session => session.finishedAt !== undefined);
  const mine = games.filter(session => session.playerId === playerId);
  const { personalBest, streak } = playerStats(state, playerId, now);
  const tierCounts = [1, 2, 3, 4, 5].map(tier => mine.reduce((count, session) =>
    count + session.rounds.filter(round => round.result?.tier === tier).length, 0));
  return { coverage: { producers: catalog.length, appellations: APPELLATIONS.length, regions: REGIONS.length,
    byRegion: REGIONS.map(({ id, name, country }) => ({ region: id, name, country: country ?? "France",
      producers: eligibleProducers(getQuestion(`region:${id}`), catalog).length,
      appellations: APPELLATIONS.filter(app => app.region === id).length })),
    byType: Object.entries(TYPE_LABELS).map(([type, label]) => ({
      type: label, count: catalog.filter(item => item.type === type).length,
    })),
    verification: { editorial: catalog.filter(item => item.verification.status === "editorial").length,
      verified: catalog.filter(item => item.verification.status === "verified").length,
      disputed: catalog.filter(item => item.verification.status === "disputed").length },
  }, play: { gamesCompleted: games.length, dailyCompletions: games.filter(session => session.mode === "daily").length,
    correctAnswers: state.submissions.filter(item => item.outcome === "correct").length,
    questionsWithMeasuredRarity: QUESTIONS.filter(question => buildSnapshot(state, question.id, now).basis === "measured").length,
    questionsTotal: QUESTIONS.length,
  }, me: { gamesPlayed: mine.length, personalBest,
    averageScore: mine.length ? Math.round(mine.reduce((sum, game) => sum + totalScore(game), 0) / mine.length) : null,
    streak, tierCounts } };
}

