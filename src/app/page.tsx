import Link from "next/link";
import { VineyardEngraving, Tendril } from "@/components/VineyardEngraving";
import { HomeStats } from "@/components/HomeStats";
import { DailyNumber } from "@/components/HomeStats";

const PRIMARY = [
  {
    href: "/play/daily",
    title: "Daily Challenge",
    note: "The same seven appellations for every player today.",
    roman: "I",
  },
  {
    href: "/play/practice",
    title: "Unlimited Practice",
    note: "Fresh challenges, unranked. Train the memory.",
    roman: "II",
  },
  {
    href: "/rooms",
    title: "Challenge a Friend",
    note: "A private room, one code, identical questions.",
    roman: "III",
  },
];

export default function Home() {
  return (
    <div className="mx-auto max-w-5xl px-5 sm:px-8">
      <section className="pt-10 text-center sm:pt-16">
        <p className="eyebrow"><DailyNumber /></p>
        <h1 className="mt-5 font-display text-[3.6rem] leading-none tracking-[0.28em] text-burgundy sm:text-[5.5rem] sm:tracking-[0.3em]">
          TERROIR
        </h1>
        <p className="mt-3 text-[0.72rem] tracking-[0.34em] uppercase text-forest">The Art of Knowing Wine</p>
        <p className="mt-6 font-display text-xl italic text-charcoal/85 sm:text-2xl">Great knowledge lies beyond the famous names.</p>
      </section>

      <div className="mx-auto mt-6 max-w-3xl">
        <VineyardEngraving className="w-full h-auto" />
      </div>

      <Tendril className="mx-auto mt-2 max-w-md" />

      <p className="mx-auto mt-6 max-w-xl text-center text-[0.95rem] leading-relaxed text-charcoal/85">
        Seven appellations. Twenty-five seconds each. Find the producers nobody else thinks of.
      </p>

      <section className="mx-auto mt-10 grid max-w-4xl gap-4 sm:grid-cols-3" aria-label="Game modes">
        {PRIMARY.map((m, i) => (
          <Link
            key={m.href}
            href={m.href}
            className={`group plate flex flex-col items-center px-5 py-7 text-center transition-colors hover:bg-white/70 ${
              i === 0 ? "sm:-translate-y-1 border-burgundy/60" : ""
            }`}
          >
            <span className="font-display text-sm text-gold">{m.roman}</span>
            <span className={`mt-2 font-display text-[1.7rem] leading-tight ${i === 0 ? "text-burgundy" : "text-charcoal"}`}>{m.title}</span>
            <span className="mt-2 text-[0.8rem] leading-relaxed text-ink-muted">{m.note}</span>
            <span className="mt-5 text-[0.7rem] tracking-[0.24em] uppercase text-burgundy/80 group-hover:text-burgundy">
              {i === 0 ? "Begin" : "Enter"} →
            </span>
          </Link>
        ))}
      </section>

      <HomeStats />

      <section className="mx-auto mt-10 flex max-w-4xl flex-col items-center gap-3 text-center sm:flex-row sm:justify-center sm:gap-10">
        <Link href="/play/regional" className="font-display text-lg text-forest underline decoration-gold/70 underline-offset-4 hover:text-burgundy">
          Regional Challenge
        </Link>
        <span className="hidden text-gold sm:inline">·</span>
        <Link href="/play/expert" className="font-display text-lg text-forest underline decoration-gold/70 underline-offset-4 hover:text-burgundy">
          Expert Mode <span className="text-sm italic text-ink-muted">— niche appellations, fifteen seconds</span>
        </Link>
      </section>
    </div>
  );
}
