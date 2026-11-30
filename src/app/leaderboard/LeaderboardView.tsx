"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const noSubscribe = () => () => {};
import { TierPip } from "@/components/RarityBadge";
import { Tendril } from "@/components/VineyardEngraving";
import { parisDateKey } from "@/lib/tiers";

interface Entry {
  position: number;
  displayName: string;
  score: number;
  correctCount: number;
  tiers: (number | null)[];
  isMe: boolean;
}
interface Board {
  dateKey: string;
  challengeNumber: number;
  entries: Entry[];
  total: number;
}

function shiftDate(key: string, days: number) {
  const d = new Date(key + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function LeaderboardView() {
  // The current date is only read in the browser, so the page can be prerendered.
  const today = useSyncExternalStore(noSubscribe, parisDateKey, () => "");
  const [chosenDate, setChosenDate] = useState<string | null>(null);
  const date = chosenDate ?? today;
  const setDate = (next: string | ((d: string) => string)) =>
    setChosenDate((cur) => (typeof next === "function" ? next(cur ?? today) : next));
  const [loadedBoard, setBoard] = useState<Board | null>(null);
  const board = loadedBoard?.dateKey === date ? loadedBoard : null;
  const [name, setName] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!date) return;
    let active = true;
    fetch(`/api/leaderboard?date=${date}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((result) => { if (active) setBoard(result); })
      .catch(() => { if (active) setBoard({ dateKey: date, challengeNumber: 0, entries: [], total: 0 }); });
    return () => { active = false; };
  }, [date]);

  useEffect(() => {
    fetch("/api/player").then((r) => r.json()).then((p) => p?.displayName && setName(p.displayName)).catch(() => {});
  }, []);

  const saveName = async () => {
    await fetch("/api/player", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ displayName: name }) });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
    setDate((d) => d); // refresh
  };

  return (
    <div className="mx-auto max-w-3xl px-5 pt-12 sm:px-8">
      <header className="text-center">
        <p className="eyebrow">First attempts only · verified sessions</p>
        <h1 className="mt-3 font-display text-5xl text-burgundy">Leaderboard</h1>
        <Tendril className="mx-auto mt-5 max-w-xs" />
      </header>

      <div className="mt-8 flex items-center justify-between">
        <button onClick={() => setDate(shiftDate(date, -1))} className="text-sm text-forest underline decoration-gold">← Previous day</button>
        <p className="font-display text-xl">
          {board?.challengeNumber ? `No. ${board.challengeNumber}` : ""} <span className="text-sm text-ink-muted">{date}</span>
        </p>
        <button disabled={date >= today} onClick={() => setDate(shiftDate(date, 1))} className="text-sm text-forest underline decoration-gold disabled:opacity-30">
          Next day →
        </button>
      </div>

      <ol className="mt-4 divide-y divide-gold/25 border-y border-gold/30">
        {!board && <li className="py-10 text-center italic text-ink-muted">Consulting the register…</li>}
        {board && board.entries.length === 0 && (
          <li className="py-10 text-center italic text-ink-muted">No ranked games for this day yet.</li>
        )}
        {board?.entries.map((e) => (
          <li key={e.position + e.displayName} className={`flex items-center gap-3 py-2.5 ${e.isMe ? "bg-gold/10" : ""}`}>
            <span className="w-8 text-right font-display text-xl text-gold tabular-nums">{e.position}</span>
            <span className="min-w-0 flex-1 truncate font-display text-xl">
              {e.displayName}
              {e.isMe && <span className="ml-2 text-xs not-italic text-forest">you</span>}
            </span>
            <span className="hidden gap-0.5 sm:flex">
              {e.tiers.map((t, i) => <TierPip key={i} level={t} size={16} />)}
            </span>
            <span className="w-16 text-right font-display text-xl tabular-nums text-burgundy">{e.score}</span>
          </li>
        ))}
      </ol>
      {board && board.total > board.entries.length && <p className="mt-2 text-xs text-ink-muted">Top {board.entries.length} of {board.total}.</p>}

      <section className="mt-10 plate px-5 py-5">
        <p className="font-display text-xl">Your name on the board</p>
        <div className="mt-3 flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={24}
            placeholder="Anonymous taster"
            className="flex-1 rounded-sm border border-gold/60 bg-white/70 px-3 py-2 focus:border-burgundy focus:outline-none"
            aria-label="Display name"
          />
          <button onClick={saveName} className="rounded-sm bg-burgundy px-5 text-xs tracking-[0.16em] uppercase text-ivory">
            {saved ? "Saved" : "Save"}
          </button>
        </div>
      </section>
    </div>
  );
}
