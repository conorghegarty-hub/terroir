"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Tendril } from "@/components/VineyardEngraving";

export default function RoomsPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const call = async (url: string) => {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: name.trim() || undefined }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Something went wrong");
      router.push(`/rooms/${d.code}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-5 pt-14 sm:px-8">
      <header className="text-center">
        <p className="eyebrow">Private rooms</p>
        <h1 className="mt-3 font-display text-5xl text-burgundy">Challenge a Friend</h1>
        <p className="mt-4 leading-relaxed text-charcoal/85">
          Everyone in the room receives the same seven questions and the same timers. The highest total wins, and total response
          time breaks a tie.
        </p>
        <Tendril className="mx-auto mt-6 max-w-xs" />
      </header>

      <label className="mt-8 block">
        <span className="eyebrow">Your name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={24}
          placeholder="e.g. Hélène"
          className="mt-2 w-full rounded-sm border border-gold/60 bg-white/70 px-4 py-3 focus:border-burgundy focus:outline-none"
        />
      </label>

      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        <section className="plate px-5 py-5 text-center">
          <p className="font-display text-2xl">Open a room</p>
          <p className="mt-1 text-sm text-ink-muted">You will receive a code to share.</p>
          <button disabled={busy} onClick={() => call("/api/rooms")} className="mt-4 w-full rounded-sm bg-burgundy py-3 text-xs tracking-[0.18em] uppercase text-ivory disabled:opacity-50">
            Create room
          </button>
        </section>
        <section className="plate px-5 py-5 text-center">
          <p className="font-display text-2xl">Join a room</p>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
            placeholder="CODE"
            aria-label="Room code"
            className="mt-3 w-full rounded-sm border border-gold/60 bg-white/70 px-3 py-2 text-center font-display text-2xl tracking-[0.4em] focus:border-burgundy focus:outline-none"
          />
          <button
            disabled={busy || code.length < 4}
            onClick={() => call(`/api/rooms/${code}/join`)}
            className="mt-3 w-full rounded-sm border border-burgundy py-3 text-xs tracking-[0.18em] uppercase text-burgundy disabled:opacity-40"
          >
            Join
          </button>
        </section>
      </div>
      {err && <p className="mt-4 text-center text-sm text-burgundy">{err}</p>}
    </div>
  );
}
