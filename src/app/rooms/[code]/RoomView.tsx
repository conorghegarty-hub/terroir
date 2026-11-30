"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { RoomState } from "@/lib/api-types";
import { GamePlayer } from "@/components/GamePlayer";

export function RoomView({ code }: { code: string }) {
  const [room, setRoom] = useState<RoomState | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [judged, setJudged] = useState(0);
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);
  const [playerId, setPlayerId] = useState<string>();

  const poll = useCallback(async () => {
    try {
      const r = await fetch(`/api/rooms/${code}`, { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Room not found");
      setRoom(d);
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [code]);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    fetch("/api/player", { cache: "no-store" }).then(async response => {
      if (response.ok && active) {
        const { playerId } = await response.json();
        if (active) setPlayerId(playerId);
      }
    }).catch(() => undefined).finally(() => {
      if (!active) return;
      void poll();
      timer = setInterval(poll, 1000);
    });
    return () => { active = false; clearInterval(timer); };
  }, [poll]);

  const start = async () => {
    await fetch(`/api/rooms/${code}/start`, { method: "POST" });
    poll();
  };

  const join = async () => {
    await fetch(`/api/rooms/${code}/join`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    poll();
  };

  if (err && !room) {
    return (
      <div className="mx-auto max-w-xl px-5 py-24 text-center">
        <p className="font-display text-3xl text-burgundy">{err}</p>
        <Link href="/rooms" className="mt-6 inline-block text-sm underline decoration-gold">Back to rooms</Link>
      </div>
    );
  }
  if (!room) return <div className="mx-auto mt-24 h-40 max-w-md animate-pulse rounded-sm bg-parchment/60" />;

  const standings = [...room.players].sort((a, b) => b.score - a.score || a.totalResponseMs - b.totalResponseMs);
  const amIn = room.isHost || room.players.some((p) => p.playerId === playerId);

  if (room.status === "playing" && room.mySessionId && !done) {
    const canAdvance = room.round > judged || room.players.every((p) => p.answeredCurrent);
    return (
      <div>
        <Scoreboard room={room} compact />
        <GamePlayer
          mode="room"
          sessionId={room.mySessionId}
          canAdvance={canAdvance}
          onRoundJudged={(r, round) => {
            setJudged(round);
            if (r.finished) setDone(true);
            poll();
          }}
          resultsHref={() => `/rooms/${code}`}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-5 pt-12 text-center sm:px-8">
      <p className="eyebrow">Private room</p>
      <button
        onClick={() => {
          navigator.clipboard?.writeText(`${location.origin}/rooms/${code}`);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="mt-3 font-display text-6xl tracking-[0.3em] text-burgundy"
        title="Copy invitation link"
      >
        {code}
      </button>
      <p className="text-xs text-ink-muted">{copied ? "Invitation link copied" : "Tap the code to copy the invitation link"}</p>

      {room.status === "lobby" && (
        <>
          <ul className="mx-auto mt-8 max-w-sm divide-y divide-gold/30 border-y border-gold/30 text-left">
            {room.players.map((p) => (
              <li key={p.playerId} className="flex justify-between py-2 font-display text-xl">
                {p.name}
                {p.playerId === room.hostPlayerId && <span className="text-xs not-italic text-ink-muted">host</span>}
              </li>
            ))}
          </ul>
          {!amIn && (
            <button onClick={join} className="mt-6 rounded-sm border border-burgundy px-8 py-3 text-xs tracking-[0.18em] uppercase text-burgundy">
              Join this room
            </button>
          )}
          {room.isHost ? (
            <button onClick={start} disabled={room.players.length < 1} className="mt-6 w-full rounded-sm bg-burgundy py-4 text-xs tracking-[0.2em] uppercase text-ivory">
              Start the match
            </button>
          ) : (
            <p className="mt-6 italic text-ink-muted">Waiting for the host to begin…</p>
          )}
        </>
      )}

      {(room.status === "finished" || done) && (
        <section className="mt-8">
          <p className="font-display text-3xl">
            {room.status === "finished" && room.winner ? <>Victory to <span className="text-burgundy">{room.winner.name}</span></> : "Waiting for the others to finish…"}
          </p>
          <Scoreboard room={{ ...room, players: standings }} />
          {room.mySessionId && (
            <Link href={`/results/${room.mySessionId}`} className="mt-6 inline-block text-sm underline decoration-gold underline-offset-2">
              Review my answers
            </Link>
          )}
        </section>
      )}
    </div>
  );
}

function Scoreboard({ room, compact }: { room: RoomState; compact?: boolean }) {
  const list = [...room.players].sort((a, b) => b.score - a.score || a.totalResponseMs - b.totalResponseMs);
  if (compact) {
    return (
      <div className="mx-auto flex max-w-3xl flex-wrap justify-center gap-x-6 gap-y-1 px-4 pt-4 text-xs text-ink-muted">
        {list.map((p) => (
          <span key={p.playerId}>
            {p.name} <strong className="tabular-nums text-charcoal">{p.score}</strong>
            {p.answeredCurrent ? " ✓" : ""}
          </span>
        ))}
      </div>
    );
  }
  return (
    <ol className="mx-auto mt-6 max-w-sm divide-y divide-gold/30 border-y border-gold/30 text-left">
      {list.map((p, i) => (
        <li key={p.playerId} className="flex items-center gap-3 py-2">
          <span className="w-6 font-display text-lg text-gold">{i + 1}</span>
          <span className="flex-1 font-display text-xl">{p.name}</span>
          <span className="text-xs text-ink-muted tabular-nums">{(p.totalResponseMs / 1000).toFixed(1)}s</span>
          <span className="w-12 text-right font-display text-xl tabular-nums text-burgundy">{p.score}</span>
        </li>
      ))}
    </ol>
  );
}
