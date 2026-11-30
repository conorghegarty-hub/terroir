"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ResultsResponse } from "@/lib/api-types";
import { RarityBadge, TierPip } from "@/components/RarityBadge";
import { Tendril } from "@/components/VineyardEngraving";
import { ShareCard } from "@/components/ShareCard";
import { tierByLevel } from "@/lib/tiers";

const OUTCOME: Record<string, string> = {
  correct: "",
  wrong_appellation: "Not under this appellation",
  unrecognised: "Not recognised",
  duplicate: "Already named",
  timeout: "No answer in time",
  invalid: "No answer",
};

export function ResultsView({ sessionId }: { sessionId: string }) {
  const [data, setData] = useState<ResultsResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/game/${sessionId}/results`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Results unavailable");
        setData(d);
      })
      .catch((e) => setErr(e.message));
  }, [sessionId]);

  if (err) {
    return (
      <div className="mx-auto max-w-xl px-5 py-20 text-center">
        <p className="font-display text-3xl text-burgundy">{err}</p>
        <Link href="/" className="mt-6 inline-block text-sm underline decoration-gold">Return home</Link>
      </div>
    );
  }
  if (!data) return <div className="mx-auto mt-24 h-40 max-w-md animate-pulse rounded-sm bg-parchment/60" />;

  const heading =
    data.mode === "daily" ? `Daily Challenge No. ${data.challengeNumber}` : data.mode === "room" ? "Match with friends" : data.mode === "expert" ? "Expert Mode" : data.mode === "regional" ? "Regional Challenge" : "Practice";

  return (
    <div className="mx-auto max-w-3xl px-5 pt-12 sm:px-8">
      <header className="text-center">
        <p className="eyebrow">{heading}{!data.ranked && data.mode === "daily" ? " · unranked replay" : ""}</p>
        <p className="mt-6 font-display text-[5.5rem] leading-none text-burgundy tabular-nums">{data.totalScore}</p>
        <p className="mt-1 text-sm tracking-[0.2em] text-ink-muted">OUT OF {data.rounds.length * 100}</p>
        <p className="mt-5 font-display text-4xl italic text-charcoal">{data.title}</p>
        <div className="mt-5 flex justify-center gap-1.5">
          {data.rounds.map((r) => (
            <TierPip key={r.round} level={r.points > 0 ? r.tierLevel : null} size={26} />
          ))}
        </div>
      </header>

      <Tendril className="mx-auto mt-8 max-w-sm" />

      <dl className="mt-8 grid grid-cols-2 gap-y-6 text-center sm:grid-cols-4">
        <Stat k="Correct" v={`${data.correctCount} / ${data.rounds.length}`} />
        <Stat k="Daily rank" v={data.rank ? `${data.rank.position} of ${data.rank.of}` : "—"} />
        <Stat k="Personal best" v={data.personalBest != null ? String(data.personalBest) : "—"} />
        <Stat k="Streak" v={`${data.streak} ${data.streak === 1 ? "day" : "days"}`} />
      </dl>

      {data.rarest && (
        <section className="mt-10 plate flex flex-col items-center gap-4 px-6 py-6 text-center sm:flex-row sm:text-left">
          <RarityBadge level={data.rarest.tierLevel} size={80} showName={false} />
          <div>
            <p className="eyebrow">Rarest correct answer</p>
            <p className="mt-1 font-display text-3xl">{data.rarest.producerName}</p>
            <p className="text-sm text-ink-muted">
              Round {data.rarest.round} · {tierByLevel(data.rarest.tierLevel).name}
            </p>
          </div>
        </section>
      )}

      <section className="mt-12">
        <h2 className="font-display text-3xl">Round by round</h2>
        <ol className="mt-4 divide-y divide-gold/30 border-y border-gold/30">
          {data.rounds.map((r) => {
            const rev = data.review.find((x) => x.questionId === r.question.id);
            const isOpen = open === r.question.id;
            return (
              <li key={r.round} className="py-3">
                <div className="flex items-center gap-3">
                  <TierPip level={r.points > 0 ? r.tierLevel : null} size={24} />
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-xl leading-tight">
                      {r.question.name}
                      <span className="ml-2 text-xs not-italic text-ink-muted">{r.question.regionName}</span>
                    </p>
                    <p className="truncate text-sm text-ink-muted">
                      {r.producer ? r.producer.name : r.answer ? <>&ldquo;{r.answer}&rdquo;</> : "—"}
                      {OUTCOME[r.outcome] ? <span className="italic"> · {OUTCOME[r.outcome]}</span> : null}
                    </p>
                  </div>
                  <span className="w-14 text-right font-display text-xl tabular-nums text-burgundy">{r.points}</span>
                </div>
                {rev && (
                  <div className="mt-2 pl-9">
                    <button onClick={() => setOpen(isOpen ? null : r.question.id)} className="text-xs tracking-[0.12em] uppercase text-forest underline decoration-gold underline-offset-2">
                      {isOpen ? "Hide" : "Discover"} other producers ({rev.total})
                    </button>
                    {isOpen && (
                      <ul className="mt-2 columns-1 gap-6 text-sm sm:columns-2">
                        {rev.producers.map((p) => (
                          <li key={p.name + p.commune} className="flex break-inside-avoid items-center gap-2 py-0.5">
                            <TierPip level={p.tierLevel} size={16} />
                            <span>{p.name}</span>
                            <span className="text-xs text-ink-muted">{p.commune}</span>
                          </li>
                        ))}
                        {rev.total > rev.producers.length && (
                          <li className="py-0.5 text-xs italic text-ink-muted">and {rev.total - rev.producers.length} more in the Wine Atlas</li>
                        )}
                      </ul>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <ShareCard data={data} />

      <div className="mt-12 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
        <Link href="/play/practice" className="w-full rounded-sm bg-burgundy px-8 py-3 text-center text-sm tracking-[0.16em] uppercase text-ivory sm:w-auto">
          Unlimited practice
        </Link>
        <Link href="/leaderboard" className="w-full rounded-sm border border-burgundy px-8 py-3 text-center text-sm tracking-[0.16em] uppercase text-burgundy sm:w-auto">
          Leaderboard
        </Link>
      </div>
    </div>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="eyebrow">{k}</dt>
      <dd className="mt-1 font-display text-2xl tabular-nums">{v}</dd>
    </div>
  );
}
