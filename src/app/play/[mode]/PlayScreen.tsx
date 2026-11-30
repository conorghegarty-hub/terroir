"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GamePlayer } from "@/components/GamePlayer";
import type { GeoResponse } from "@/lib/api-types";

type Mode = "daily" | "practice" | "regional" | "expert";

const INTRO: Record<Mode, { title: string; body: string }> = {
  daily: { title: "Daily Challenge", body: "Seven appellations, the same for every player today. Your first attempt is the one that counts." },
  practice: { title: "Unlimited Practice", body: "A fresh set of seven questions. Nothing here touches the leaderboard." },
  regional: { title: "Regional Challenge", body: "Choose a region and test the depth of your knowledge there." },
  expert: { title: "Expert Mode", body: "Only niche appellations. Fifteen seconds a round." },
};

export function PlayScreen({ mode, region }: { mode: Mode; region?: string }) {
  const [assisted, setAssisted] = useState(false);
  const [started, setStarted] = useState(false);
  const [chosenRegion, setChosenRegion] = useState<string | undefined>(region);
  const [geo, setGeo] = useState<GeoResponse | null>(null);

  useEffect(() => {
    if (mode !== "regional") return;
    fetch("/api/geo").then((r) => r.json()).then(setGeo).catch(() => {});
  }, [mode]);

  if (started) return <GamePlayer mode={mode} region={chosenRegion} assisted={assisted} />;

  const countries = [...new Set(geo?.regions.map(region => region.country))];
  const intro = INTRO[mode];
  const ready = mode !== "regional" || !!chosenRegion;

  return (
    <div className="mx-auto max-w-xl px-5 pt-14 text-center sm:px-8">
      <p className="eyebrow">Before you begin</p>
      <h1 className="mt-3 font-display text-5xl text-burgundy">{intro.title}</h1>
      <p className="mt-4 leading-relaxed text-charcoal/85">{intro.body}</p>

      {mode === "regional" && (
        <div className="mt-8 space-y-4 text-left">
          {countries.map(country => <fieldset key={country} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <legend className="eyebrow mb-2">{country}</legend>
            {geo?.regions.filter(region => region.country === country).map((r) => (
            <button
              key={r.id}
              onClick={() => setChosenRegion(r.id)}
              className={`rounded-sm border px-3 py-2.5 font-display text-lg leading-tight transition-colors ${
                chosenRegion === r.id ? "border-burgundy bg-burgundy text-ivory" : "border-gold/50 bg-white/50 hover:border-burgundy"
              }`}
            >
              {r.name}
              <span className={`block text-[0.7rem] italic ${chosenRegion === r.id ? "text-ivory/80" : "text-ink-muted"}`}>{r.frenchName}</span>
            </button>
          ))}
          </fieldset>)}
          {!geo && <p className="col-span-full text-center text-sm text-ink-muted">Unrolling the map…</p>}
        </div>
      )}

      <ul className="mx-auto mt-8 max-w-sm space-y-1.5 text-left text-[0.85rem] text-ink-muted">
        <li>· Three seconds to read, then {mode === "expert" ? "fifteen" : "twenty-five"} seconds to answer.</li>
        <li>· Rarer correct answers score more, up to 100 a round.</li>
        {(mode === "daily") && <li>· The Wine Atlas stays closed until you finish.</li>}
      </ul>

      {mode === "practice" && <label className="mt-6 flex items-center justify-center gap-2 text-sm">
        <input type="checkbox" checked={assisted} onChange={event => setAssisted(event.target.checked)} />
        Learning mode: suggestions shown, results unranked
      </label>}

      <button
        disabled={!ready}
        onClick={() => setStarted(true)}
        className="mt-10 w-full rounded-sm bg-burgundy py-4 text-sm tracking-[0.2em] uppercase text-ivory hover:bg-burgundy-soft disabled:opacity-40"
      >
        Begin
      </button>
      <Link href="/how-to-play" className="mt-4 inline-block text-sm text-ink-muted underline decoration-gold underline-offset-2">
        How scoring works
      </Link>
    </div>
  );
}
