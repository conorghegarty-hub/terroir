"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  AnswerResponse,
  GameMode,
  RoundResponse,
  StartGameResponse,
  SuggestResponse,
} from "@/lib/api-types";
import { letterCount, normalize } from "@/lib/producer-name";
import { FranceMap } from "./FranceMap";
import { RoundProgress, TimerRing } from "./GameChrome";
import { RarityBadge } from "./RarityBadge";

type Phase = "starting" | "loading" | "waiting" | "read" | "answer" | "submitting" | "ambiguous" | "reveal" | "error";

interface Props {
  mode: GameMode;
  region?: string;
  assisted?: boolean;
  /** Pre-created session (multiplayer rooms). */
  sessionId?: string;
  /** Called after each judged round (rooms use it to refresh the scoreboard). */
  onRoundJudged?: (r: AnswerResponse, round: number) => void;
  /** Rooms advance rounds together; when provided, "Next round" waits for this to be true. */
  canAdvance?: boolean;
  resultsHref?: (sessionId: string) => string;
}

async function post<T>(url: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    method: "POST", signal,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error((data && (data.error || data.message)) || `Request failed (${res.status})`),
    { status: res.status });
  return data as T;
}

// One start request per mount, even when React runs effects twice (Strict Mode).
// The player cookie is established first so concurrent requests can't mint two identities.
const pendingStarts = new Map<string, Promise<StartGameResponse>>();
function startOnce(mode: GameMode, region?: string, presetSession?: string, assisted?: boolean): Promise<StartGameResponse> {
  const key = `${mode}|${region ?? ""}|${presetSession ?? ""}|${!!assisted}`;
  const existing = pendingStarts.get(key);
  if (existing) return existing;
  const p = (async () => {
    await fetch("/api/player", { cache: "no-store" }).catch(() => {});
    return presetSession
      ? post<StartGameResponse>(`/api/game/${presetSession}/resume`)
      : post<StartGameResponse>("/api/game", { mode, region, assisted });
  })();
  pendingStarts.set(key, p);
  p.finally(() => setTimeout(() => pendingStarts.delete(key), 1500)).catch(() => {});
  return p;
}

export function GamePlayer({ mode, region, assisted, sessionId: presetSession, onRoundJudged, canAdvance = true, resultsHref }: Props) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("starting");
  const [error, setError] = useState<string | null>(null);
  const [game, setGame] = useState<StartGameResponse | null>(null);
  const [round, setRound] = useState<RoundResponse | null>(null);
  const [answer, setAnswer] = useState("");
  const [suggestionResult, setSuggestionResult] = useState<{ key: string; data: SuggestResponse }>();
  const [dismissed, setDismissed] = useState("");
  const [highlighted, setHighlighted] = useState(-1);
  const suggestionCache = useRef(new Map<string, SuggestResponse>());
  const listId = useId();
  const normalized = normalize(answer);
  const sessionId = game?.sessionId;
  const roundNumber = round?.round;
  const learning = game?.assisted === true;
  const suggestionKey = JSON.stringify([sessionId, roundNumber, normalized]);
  const canSuggest = phase === "answer" && letterCount(normalized) >= (learning ? 3 : 5);
  const panel = canSuggest && dismissed !== suggestionKey && suggestionResult?.key === suggestionKey
    ? suggestionResult.data : undefined;
  const suggestions = panel?.suggestions ?? [];
  const [reveal, setReveal] = useState<AnswerResponse | null>(null);
  const [score, setScore] = useState(0);
  const [results, setResults] = useState<(number | null)[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const offset = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const submittedRound = useRef<number | null>(null);

  const serverNow = () => Date.now() + offset.current;

  // ── Start / load session ─────────────────────────────────
  const loadRound = useCallback(async (sid: string) => {
    setPhase("loading");
    setAnswer("");
    setDismissed("");
    setHighlighted(-1);
    suggestionCache.current.clear();
    setReveal(null);
    submittedRound.current = null;
    try {
      const r = await post<RoundResponse>(`/api/game/${sid}/round`);
      offset.current = r.serverNow - Date.now();
      setRound(r);
      setNow(r.serverNow);
      setScore(r.totalScore);
      setPhase(serverNow() < r.openAt ? "read" : "answer");
    } catch (e) {
      if ((e as Error).message === "waiting" || (e as { status?: number }).status === 429) {
        setPhase("waiting");
        return;
      }
      setError((e as Error).message);
      setPhase("error");
    }
  }, []);

  useEffect(() => {
    if (phase !== "waiting" || !game) return;
    const timer = setTimeout(() => void loadRound(game.sessionId), 750);
    return () => clearTimeout(timer);
  }, [game, loadRound, phase]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const g = await startOnce(mode, region, presetSession, assisted);
        if (cancelled) return;
        setGame(g);
        setScore(g.totalScore);
        await loadRound(g.sessionId);
      } catch (e) {
        if (!cancelled) {
          setError((e as Error).message);
          setPhase("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, region, presetSession, assisted, loadRound]);

  // ── Clock ────────────────────────────────────────────────
  useEffect(() => {
    if (phase !== "read" && phase !== "answer" && phase !== "ambiguous") return;
    const id = setInterval(() => {
      const current = serverNow();
      setNow(current);
      if (phase === "read" && round && current >= round.openAt) {
        setPhase("answer");
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    }, 100);
    return () => clearInterval(id);
  }, [phase, round]);

  // ── Submit ───────────────────────────────────────────────
  const submit = useCallback(
    async (confirmProducerId?: string) => {
      if (!game || !round) return;
      if (submittedRound.current === round.round && !confirmProducerId) return;
      submittedRound.current = round.round;
      setPhase("submitting");
      try {
        const r = await post<AnswerResponse>(`/api/game/${game.sessionId}/answer`, {
          round: round.round,
          answer,
          confirmProducerId,
        });
        if (r.outcome === "ambiguous") {
          setReveal(r);
          setPhase("ambiguous");
          return;
        }
        if (r.outcome === "early") {
          submittedRound.current = null;
          setPhase("answer");
          return;
        }
        setReveal(r);
        setScore(r.totalScore);
        setResults((prev) => {
          const next = [...prev];
          next[round.round - 1] = r.points > 0 ? r.tier?.level ?? 0 : 0;
          return next;
        });
        setPhase("reveal");
        onRoundJudged?.(r, round.round);
      } catch (e) {
        setError((e as Error).message);
        setPhase("error");
      }
    },
    [game, round, onRoundJudged, answer],
  );

  // Auto-submit whatever is typed when the clock runs out.
  useEffect(() => {
    if (!round || (phase !== "answer" && phase !== "ambiguous")) return;
    const timer = setTimeout(() => {
      if (phase === "ambiguous") submittedRound.current = null;
      void submit();
    }, Math.max(0, round.deadline - serverNow()));
    return () => clearTimeout(timer);
  }, [phase, round, submit]);

  const next = () => {
    if (!game || !reveal) return;
    if (reveal.finished) {
      router.push(resultsHref ? resultsHref(game.sessionId) : `/results/${game.sessionId}`);
    } else {
      loadRound(game.sessionId);
    }
  };

  useEffect(() => {
    if (!sessionId || !roundNumber || !canSuggest || dismissed === suggestionKey) return;
    const controller = new AbortController();
    const cache = suggestionCache.current;
    const timer = setTimeout(async () => {
      try {
        const data = cache.get(suggestionKey) ?? await post<SuggestResponse>(`/api/game/${sessionId}/suggest`,
          { round: roundNumber, input: normalized }, controller.signal);
        if (controller.signal.aborted) return;
        cache.delete(suggestionKey);
        cache.set(suggestionKey, data);
        if (cache.size > 32) cache.delete(cache.keys().next().value!);
        setSuggestionResult({ key: suggestionKey, data });
      } catch {
        // Suggestions are optional while answering.
      }
    }, 220);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [sessionId, roundNumber, canSuggest, dismissed, suggestionKey, normalized]);

  const acceptSuggestion = (name: string) => {
    setDismissed(JSON.stringify([sessionId, roundNumber, normalize(name)]));
    setHighlighted(-1);
    setAnswer(name);
    inputRef.current?.focus();
  };

  const requestReview = async (playerEvidence: { text?: string; url?: string }) => {
    if (!game || !round) throw new Error("No judged round to review");
    await post("/api/review-request", { sessionId: game.sessionId, round: round.round, answer, playerEvidence });
  };

  const retry = async () => {
    if (!game || game.mode !== "daily" || !game.ranked) {
      location.reload();
      return;
    }
    setPhase("loading");
    try {
      const resumed = await post<StartGameResponse>(`/api/game/${game.sessionId}/resume`);
      if (resumed.resumeRound === undefined) {
        router.push(resultsHref ? resultsHref(resumed.sessionId) : `/results/${resumed.sessionId}`);
        return;
      }
      setGame(resumed);
      await loadRound(resumed.sessionId);
    } catch (e) {
      setError((e as Error).message);
      setPhase("error");
    }
  };

  // ── Render ───────────────────────────────────────────────
  if (phase === "error") {
    return (
      <div className="mx-auto max-w-xl px-5 py-20 text-center">
        <p className="font-display text-3xl text-burgundy">The cellar door is stuck.</p>
        <p className="mt-3 text-ink-muted">{error}</p>
        <button onClick={retry} className="mt-6 rounded-sm border border-burgundy px-6 py-2 text-sm tracking-widest uppercase text-burgundy">
          Try again
        </button>
      </div>
    );
  }

  const total = game?.totalRounds ?? 7;
  const limit = game?.timeLimitSec ?? 25;
  const q = round?.question;
  const remaining = round ? (phase === "read" ? limit : Math.max(0, (round.deadline - now) / 1000)) : limit;
  const readLeft = round ? Math.max(0, (round.openAt - now) / 1000) : 0;
  const inputEnabled = phase === "answer";

  return (
    <div className="mx-auto max-w-3xl px-4 pb-10 sm:px-8">
      {/* Top bar */}
      <div className="pt-6">
        <div className="flex items-end justify-between text-[0.8rem] text-burgundy">
          <span className="tracking-[0.08em]">
            {learning && <span className="mr-3 eyebrow">Learning mode</span>}
            Round {round?.round ?? 1} of {total}
            {game?.challengeNumber ? <span className="ml-3 text-ink-muted">Daily No. {game.challengeNumber}</span> : null}
            {game && !game.ranked && mode === "daily" ? <span className="ml-3 italic text-ink-muted">unranked replay</span> : null}
          </span>
          <span className="tabular-nums">{score} / {total * 100} pts</span>
        </div>
        <div className="mt-2.5">
          <RoundProgress total={total} current={round?.round ?? 1} results={results} />
        </div>
      </div>

      {/* Question */}
      <section className="mt-6 flex flex-col items-center text-center" aria-live="polite">
        <div className="relative">
          <TimerRing remaining={remaining} total={limit} />
          {phase === "read" && (
            <span className="absolute -right-24 top-1/2 -translate-y-1/2 text-[0.7rem] tracking-[0.2em] uppercase text-ink-muted">
              read · {Math.ceil(readLeft)}
            </span>
          )}
        </div>

        {q ? (
          <div key={q.id} className="fade-up">
            <p className="mt-5 eyebrow">
              {q.kind === "appellation" ? [q.subregion, q.regionName].filter(Boolean).join(" · ") : q.country}
              <span className="mx-2 text-gold">·</span>
              {q.roundLabel}
            </p>
            <h1 className="mt-2 font-display text-5xl font-medium leading-tight text-burgundy sm:text-6xl">{q.name}</h1>
            <p className="mt-2 text-[0.95rem] text-charcoal/85">
              {q.kind === "region" ? "Name a producer from this region." : "Name a producer making wine under this appellation."}
            </p>
            {q.scope && <p className="mt-1 text-[0.78rem] italic text-ink-muted">{q.scope}</p>}
          </div>
        ) : (
          <div className="mt-8 h-28 w-56 animate-pulse rounded-sm bg-parchment/70" />
        )}

        {q && (q.country === "France" ? (
          <div className="mt-5 w-40 opacity-90 sm:w-48">
            <FranceMap points={[{ id: q.id, label: q.name, lat: q.lat, lon: q.lon, kind: q.kind }]} highlightId={q.id} />
          </div>
        ) : q.kind === "appellation" && <p className="eyebrow mt-4">{q.country}</p>)}
      </section>

      {/* Answer form */}
      {phase !== "reveal" && phase !== "ambiguous" && (
        <form
          className="mt-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (inputEnabled && answer.trim()) submit();
          }}
        >
          <label htmlFor="answer" className="sr-only">Producer name</label>
          <input
            id="answer"
            ref={inputRef}
            value={answer}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={suggestions.length > 0}
            aria-controls={suggestions.length ? listId : undefined}
            aria-activedescendant={suggestions[highlighted] ? `${listId}-${highlighted}` : undefined}
            onChange={event => {
              setAnswer(event.target.value);
              setHighlighted(-1);
              setDismissed("");
            }}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Escape" && panel) {
                event.preventDefault();
                setDismissed(suggestionKey);
                setHighlighted(-1);
              } else if (suggestions.length && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
                event.preventDefault();
                const step = event.key === "ArrowDown" ? 1 : -1;
                setHighlighted(i => i < 0 && step < 0 ? suggestions.length - 1
                  : (i + step + suggestions.length) % suggestions.length);
              } else if (!event.shiftKey && event.key === "Tab" && suggestions.length) {
                // Tab accepts the highlighted suggestion, or the first one if none is highlighted.
                event.preventDefault();
                acceptSuggestion(suggestions[highlighted >= 0 ? highlighted : 0]);
              } else if (event.key === "Enter" && suggestions[highlighted]) {
                // Enter only accepts when the player has explicitly highlighted a suggestion.
                event.preventDefault();
                acceptSuggestion(suggestions[highlighted]);
              }
            }}
            disabled={!inputEnabled}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="send"
            maxLength={120}
            placeholder={phase === "read" ? "Read the appellation…" : "Enter producer name…"}
            className="w-full rounded-sm border border-gold/60 bg-white/70 px-5 py-4 text-lg text-charcoal placeholder:text-ink-muted/60 focus:border-burgundy focus:outline-none disabled:opacity-60"
          />
          {(suggestions.length > 0 || panel?.hint) && (
            <div className="producer-suggestions mt-1 rounded-[2px] border border-gold/60 bg-ivory px-4 py-2">
              {panel?.hint && <p role="status" className="text-sm text-ink-muted">{panel.hint}</p>}
              {suggestions.length > 0 && <>
                <p id={`${listId}-label`} className="eyebrow">Did you mean?</p>
                <ul role="listbox" id={listId} aria-labelledby={`${listId}-label`}>
                  {suggestions.map((name, i) => <li key={i} id={`${listId}-${i}`} role="option"
                    aria-selected={highlighted === i} onMouseDown={event => event.preventDefault()}
                    onClick={() => acceptSuggestion(name)}
                    className="cursor-pointer px-2 py-1 font-display text-xl text-burgundy hover:bg-parchment aria-selected:bg-parchment">
                    {name}
                  </li>)}
                </ul>
              </>}
            </div>
          )}
          <button
            type="submit"
            disabled={!inputEnabled || !answer.trim()}
            className="mt-3 w-full rounded-sm bg-burgundy py-3.5 text-sm font-medium tracking-[0.16em] uppercase text-ivory transition-colors hover:bg-burgundy-soft disabled:bg-burgundy/45"
          >
            {phase === "submitting" ? "Consulting the register…" : "Submit answer"}
          </button>
        </form>
      )}

      {/* Ambiguity confirmation */}
      {phase === "ambiguous" && reveal?.candidates && (
        <section className="mt-6 plate px-5 py-5 fade-up">
          <p className="font-display text-xl text-burgundy">Which estate did you mean?</p>
          <p className="mt-1 text-sm text-ink-muted">&ldquo;{answer}&rdquo; could refer to more than one producer.</p>
          <div className="mt-4 grid gap-2">
            {reveal.candidates.map((c) => (
              <button
                key={c.id}
                onClick={() => submit(c.id)}
                className="flex items-baseline justify-between rounded-sm border border-gold/50 bg-white/60 px-4 py-3 text-left hover:border-burgundy"
              >
                <span className="font-display text-lg">{c.name}</span>
                <span className="text-xs text-ink-muted">{c.commune}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Reveal */}
      {phase === "reveal" && reveal && <Reveal r={reveal} onNext={next} canAdvance={canAdvance} onReview={requestReview} />}
    </div>
  );
}

function Reveal({
  r,
  onNext,
  canAdvance,
  onReview,
}: {
  r: AnswerResponse;
  onNext: () => void;
  canAdvance: boolean;
  onReview: (evidence: { text?: string; url?: string }) => Promise<void>;
}) {
  const correct = r.outcome === "correct";
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewSent, setReviewSent] = useState(false);
  const [reviewPending, setReviewPending] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => nextRef.current?.focus(), []);

  async function sendReview(evidence: { text?: string; url?: string }) {
    setReviewPending(true);
    setReviewError("");
    try {
      await onReview(evidence);
      setReviewSent(true);
    } catch {
      setReviewError("Your review request could not be sent. Please try again.");
    } finally {
      setReviewPending(false);
    }
  }

  const verdict: Record<string, string> = {
    correct: "Verified",
    wrong_appellation: "Not under this appellation",
    unrecognised: "Not recognised",
    duplicate: "Already named",
    timeout: "Time",
    invalid: "No answer",
  };

  return (
    <section className="mt-6 plate px-5 py-6 sm:px-8 fade-up" aria-live="polite">
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
        {correct && r.tier ? (
          <RarityBadge level={r.tier.level} size={96} />
        ) : (
          <div className="flex h-24 w-24 items-center justify-center rounded-full border border-dashed border-gold font-display text-3xl text-gold">
            0
          </div>
        )}
        <div className="flex-1 text-center sm:text-left">
          <p className={`eyebrow ${correct ? "text-forest" : "text-burgundy"}`}>
            {verdict[r.outcome] ?? r.outcome}
            {correct && <span className="ml-2 text-gold">+{r.points} pts</span>}
          </p>
          {r.producer ? (
            <>
              <h2 className="mt-1 font-display text-3xl leading-tight text-charcoal">{r.producer.name}</h2>
              <p className="mt-1 text-sm text-ink-muted">
                {r.producer.type} · {r.producer.commune} · {r.producer.appellationNames.join(", ")}
              </p>
              <p className="mt-3 text-[0.92rem] leading-relaxed text-charcoal/90">{r.producer.description}</p>
            </>
          ) : (
            <p className="mt-2 text-[0.95rem] text-charcoal/90">{r.message}</p>
          )}
          {r.producer && <p className="mt-2 text-[0.85rem] text-charcoal/80">{r.message}</p>}

          {correct && (
            <p className="mt-3 text-[0.8rem] text-ink-muted">
              {r.basis === "measured" && r.sharePct != null ? (
                <>Smoothed pick share <strong className="text-charcoal">{r.sharePct.toFixed(1)}%</strong> ({r.sampleSize} correct answers).</>
              ) : (
                <>Estimated rarity. Not enough player answers yet to measure it.</>
              )}
              {r.producer?.verificationStatus === "editorial" && <> · Entry awaiting source verification.</>}
            </p>
          )}

          {r.canRequestReview && (
            <div className="mt-3 text-[0.82rem]">
              {reviewSent ? (
                <span className="italic text-forest">Thank you. Your answer has been sent for review.</span>
              ) : reviewOpen ? (
                <form className="grid gap-2" onSubmit={event => {
                  event.preventDefault();
                  const fields = new FormData(event.currentTarget);
                  void sendReview({ text: String(fields.get("text")).trim(), url: String(fields.get("url")).trim() });
                }}>
                  <label>Evidence (optional)<textarea name="text" maxLength={500}
                    className="block w-full rounded-[2px] border border-gold/60 p-2" /></label>
                  <label>Evidence URL (optional)<input name="url" type="url" maxLength={2000}
                    className="block w-full rounded-[2px] border border-gold/60 p-2" /></label>
                  <button disabled={reviewPending} className="justify-self-start text-burgundy underline">Send review request</button>
                </form>
              ) : (
                <button onClick={() => setReviewOpen(true)} disabled={reviewPending} className="text-burgundy underline decoration-gold underline-offset-2">
                  Request a review
                </button>
              )}
              {reviewError && <span role="alert" className="block text-burgundy">{reviewError}</span>}
            </div>
          )}
        </div>
      </div>

      <div className="mt-6 flex justify-end">
        <button
          ref={nextRef}
          onClick={onNext}
          disabled={!canAdvance}
          className="w-full rounded-sm bg-forest px-8 py-3 text-sm tracking-[0.16em] uppercase text-ivory hover:bg-forest/90 disabled:opacity-50 sm:w-auto"
        >
          {!canAdvance ? "Waiting for the other players…" : r.finished ? "See results" : "Next round"}
        </button>
      </div>
    </section>
  );
}
