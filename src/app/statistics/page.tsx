"use client";

import { useEffect, useState } from "react";
import type { StatsResponse } from "@/lib/api-types";
import { Tendril } from "@/components/VineyardEngraving";
import { TIERS } from "@/lib/tiers";

export default function StatisticsPage() {
  const [s, setS] = useState<StatsResponse | null>(null);
  useEffect(() => {
    fetch("/api/stats", { cache: "no-store" }).then((r) => r.json()).then(setS).catch(() => {});
  }, []);

  const maxRegion = Math.max(1, ...(s?.coverage.byRegion.map((r) => r.producers) ?? [1]));

  return (
    <div className="mx-auto max-w-4xl px-5 pt-12 sm:px-8">
      <header className="text-center">
        <p className="eyebrow">The register</p>
        <h1 className="mt-3 font-display text-5xl text-burgundy">Statistics</h1>
        <Tendril className="mx-auto mt-5 max-w-xs" />
      </header>

      {!s ? (
        <p className="mt-16 text-center italic text-ink-muted">Counting bottles…</p>
      ) : (
        <>
          {s.me && s.me.gamesPlayed > 0 && (
            <section className="mt-10">
              <h2 className="font-display text-3xl">Your cellar book</h2>
              <dl className="mt-4 grid grid-cols-2 gap-6 sm:grid-cols-4">
                <Big k="Games played" v={s.me.gamesPlayed} />
                <Big k="Personal best" v={s.me.personalBest ?? "—"} />
                <Big k="Average score" v={s.me.averageScore != null ? Math.round(s.me.averageScore) : "—"} />
                <Big k="Streak" v={s.me.streak} />
              </dl>
              <div className="mt-6 flex flex-wrap gap-x-8 gap-y-2">
                {TIERS.map((t, i) => (
                  <p key={t.key} className="text-sm">
                    <span className="font-display text-lg" style={{ color: t.ink }}>{t.numeral}</span> {t.name}:{" "}
                    <strong className="tabular-nums">{s.me!.tierCounts[i] ?? 0}</strong>
                  </p>
                ))}
              </div>
            </section>
          )}

          <section className="mt-12">
            <h2 className="font-display text-3xl">Database coverage</h2>
            <dl className="mt-4 grid grid-cols-3 gap-6">
              <Big k="Producers" v={s.coverage.producers} />
              <Big k="Appellations" v={s.coverage.appellations} />
              <Big k="Regions" v={s.coverage.regions} />
            </dl>

            <div className="mt-8 space-y-2">
              {s.coverage.byRegion.map((r) => (
                <div key={r.region} className="grid grid-cols-[9rem_1fr_3rem] items-center gap-3 text-sm">
                  <span className="font-display text-lg leading-none">{r.name}<span className="eyebrow block mt-1">{r.country}</span></span>
                  <span className="h-2 bg-gold/20">
                    <span className="block h-2 bg-forest" style={{ width: `${(r.producers / maxRegion) * 100}%` }} />
                  </span>
                  <span className="text-right tabular-nums">{r.producers}</span>
                </div>
              ))}
            </div>

            <div className="mt-8 grid gap-8 sm:grid-cols-2">
              <div>
                <p className="eyebrow">By producer type</p>
                <ul className="mt-2 divide-y divide-gold/25">
                  {s.coverage.byType.map((t) => (
                    <li key={t.type} className="flex justify-between py-1.5 text-sm"><span>{t.type}</span><span className="tabular-nums">{t.count}</span></li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="eyebrow">Verification status</p>
                <ul className="mt-2 divide-y divide-gold/25 text-sm">
                  <li className="flex justify-between py-1.5"><span>Verified against a cited source</span><span className="tabular-nums">{s.coverage.verification.verified}</span></li>
                  <li className="flex justify-between py-1.5"><span>Editorial, awaiting verification</span><span className="tabular-nums">{s.coverage.verification.editorial}</span></li>
                  <li className="flex justify-between py-1.5"><span>Under review</span><span className="tabular-nums">{s.coverage.verification.disputed}</span></li>
                </ul>
              </div>
            </div>
          </section>

          <section className="mt-12">
            <h2 className="font-display text-3xl">Play</h2>
            <dl className="mt-4 grid grid-cols-2 gap-6 sm:grid-cols-4">
              <Big k="Games completed" v={s.play.gamesCompleted} />
              <Big k="Daily completions" v={s.play.dailyCompletions} />
              <Big k="Correct answers" v={s.play.correctAnswers} />
              <Big k="Measured questions" v={`${s.play.questionsWithMeasuredRarity} / ${s.play.questionsTotal}`} />
            </dl>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink-muted">
              A question&apos;s rarity becomes <em>measured</em> once fifty correct answers have been recorded for it. Until then,
              classifications are estimates based on producer recognition, and no player percentages are shown.
            </p>
          </section>
        </>
      )}
    </div>
  );
}

function Big({ k, v }: { k: string; v: string | number }) {
  return (
    <div>
      <dt className="eyebrow">{k}</dt>
      <dd className="mt-1 font-display text-3xl tabular-nums text-burgundy">{v}</dd>
    </div>
  );
}
