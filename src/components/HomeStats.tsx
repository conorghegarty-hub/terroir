"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { challengeNumber } from "@/lib/tiers";

const subscribe = () => () => {};
const serverNumber = () => null;

/** "Daily Challenge · No. N", computed in the browser (Europe/Paris date). */
export function DailyNumber() {
  const n = useSyncExternalStore(subscribe, challengeNumber, serverNumber);
  return <>{n && n > 0 ? `Daily Challenge · No. ${n}` : "Daily Challenge"}</>;
}

interface PlayerSummary {
  personalBest: number | null;
  streak: number;
  dailyPlayedToday?: boolean;
  todayScore?: number | null;
}

/** Personal best, streak and today's status. Shows nothing until there is something real to show. */
export function HomeStats() {
  const [p, setP] = useState<PlayerSummary | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/player", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && d && setP(d))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (!p || (p.personalBest == null && !p.streak && !p.dailyPlayedToday)) return null;

  const items = [
    p.dailyPlayedToday && p.todayScore != null ? { k: "Today", v: `${p.todayScore} / 700` } : null,
    p.personalBest != null ? { k: "Personal best", v: `${p.personalBest} / 700` } : null,
    { k: "Current streak", v: `${p.streak} ${p.streak === 1 ? "day" : "days"}` },
  ].filter(Boolean) as { k: string; v: string }[];

  return (
    <dl className="mx-auto mt-8 flex max-w-2xl flex-wrap justify-center gap-x-12 gap-y-3 text-center fade-up">
      {items.map((it) => (
        <div key={it.k}>
          <dt className="eyebrow">{it.k}</dt>
          <dd className="mt-1 font-display text-2xl text-burgundy tabular-nums">{it.v}</dd>
        </div>
      ))}
    </dl>
  );
}
