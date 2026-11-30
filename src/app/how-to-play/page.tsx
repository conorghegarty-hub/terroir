import type { Metadata } from "next";
import Link from "next/link";
import { RarityBadge } from "@/components/RarityBadge";
import { Tendril } from "@/components/VineyardEngraving";
import { PLAYER_TITLES, ROUND_LABELS, TIERS } from "@/lib/tiers";

export const metadata: Metadata = { title: "How to Play" };

export default function HowToPlay() {
  const titles = [...PLAYER_TITLES].reverse();
  return (
    <article className="mx-auto max-w-3xl px-5 pt-12 sm:px-8">
      <p className="eyebrow text-center">The rules of the cellar</p>
      <h1 className="mt-3 text-center font-display text-5xl text-burgundy">How to Play</h1>
      <Tendril className="mx-auto mt-6 max-w-xs" />

      <section className="mt-10 space-y-4 leading-relaxed text-charcoal/90">
        <p>
          Each game has seven rounds. Each round names a French wine region or appellation. You have three seconds to read it,
          then <strong className="font-semibold">twenty-five seconds</strong> to type the name of a genuine producer who makes wine under that appellation.
        </p>
        <p>
          There is no multiple choice and there are no suggestions: the answer must come from your own knowledge. Accents,
          capital letters, hyphens and common prefixes such as <em>Domaine</em>, <em>Château</em> or <em>Maison</em> do not matter, and small
          spelling slips are forgiven. If your answer could mean more than one estate, you will be asked which one you meant.
        </p>
        <p>
          A correct answer always scores, but <strong className="font-semibold">rarer answers score more</strong>. Naming the estate everyone thinks of
          earns a little. Naming the grower only a handful of players know earns a great deal. Each producer counts once per
          game.
        </p>
      </section>

      <h2 className="mt-12 font-display text-3xl text-charcoal">The five classifications</h2>
      <div className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-5">
        {TIERS.map((t) => (
          <div key={t.key} className="flex flex-col items-center text-center">
            <RarityBadge level={t.level} size={76} showName={false} />
            <p className="mt-2 font-display text-lg leading-tight">{t.name}</p>
            <p className="text-sm text-ink-muted">{t.points} points</p>
          </div>
        ))}
      </div>
      <p className="mt-6 text-sm leading-relaxed text-ink-muted">
        A wrong or missing answer scores nothing. The maximum is 700 points: seven rounds at 100.
      </p>

      <h2 className="mt-12 font-display text-3xl text-charcoal">How rarity is decided</h2>
      <div className="mt-4 space-y-4 leading-relaxed text-charcoal/90">
        <p>
          Rarity reflects <em>how often other players name a producer</em> for the same question, not the price or prestige of its
          wines. A first growth may well be the most common answer of all.
        </p>
        <p>
          Until a question has gathered at least fifty correct answers, its rarity is an <strong className="font-semibold">estimate</strong> based on
          each producer&apos;s general recognition. The reveal screen always says whether a classification is estimated or measured.
          Player percentages appear only when they come from real answers.
        </p>
        <p>
          Every player of a given daily challenge is scored against the same frozen snapshot, so playing early or late in the day
          makes no difference.
        </p>
      </div>

      <h2 className="mt-12 font-display text-3xl text-charcoal">The seven rounds</h2>
      <ol className="mt-4 divide-y divide-gold/30 border-y border-gold/30">
        {ROUND_LABELS.map((l, i) => (
          <li key={l} className="flex items-baseline gap-4 py-2.5">
            <span className="w-8 font-display text-lg text-gold">{["I", "II", "III", "IV", "V", "VI", "VII"][i]}</span>
            <span className="font-display text-xl">{l}</span>
            <span className="ml-auto text-right text-sm text-ink-muted">
              {
                [
                  "A great region",
                  "A celebrated region",
                  "An established appellation",
                  "A specialised appellation",
                  "Less widely known",
                  "Niche, few producers",
                  "Obscure, for specialists",
                ][i]
              }
            </span>
          </li>
        ))}
      </ol>

      <h2 className="mt-12 font-display text-3xl text-charcoal">Your title</h2>
      <ul className="mt-4 grid gap-x-8 gap-y-1 sm:grid-cols-2">
        {titles.map((t, i) => {
          const max = i < titles.length - 1 ? titles[i + 1].min - 1 : 700;
          return (
            <li key={t.title} className="flex justify-between border-b border-dotted border-gold/50 py-1.5">
              <span className="font-display text-lg italic">{t.title}</span>
              <span className="text-sm tabular-nums text-ink-muted">
                {t.min}–{max}
              </span>
            </li>
          );
        })}
      </ul>

      <h2 className="mt-12 font-display text-3xl text-charcoal">Modes</h2>
      <dl className="mt-4 space-y-3 leading-relaxed">
        <div><dt className="inline font-semibold">Daily Challenge.</dt> <dd className="inline">The same seven questions for everyone, one ranked attempt per day.</dd></div>
        <div><dt className="inline font-semibold">Unlimited Practice.</dt> <dd className="inline">New challenges whenever you like, never ranked.</dd></div>
        <div><dt className="inline font-semibold">Regional Challenge.</dt> <dd className="inline">Specialise in one region, such as Burgundy, Bordeaux or the Rhône.</dd></div>
        <div><dt className="inline font-semibold">Expert Mode.</dt> <dd className="inline">Niche appellations only, with fifteen seconds a round.</dd></div>
        <div><dt className="inline font-semibold">Challenge a Friend.</dt> <dd className="inline">Create a private room and share its code. Everyone gets the same questions and timers. The highest total wins, and total response time breaks a tie.</dd></div>
      </dl>

      <h2 id="data" className="mt-12 font-display text-3xl text-charcoal">About the data</h2>
      <div className="mt-4 space-y-4 leading-relaxed text-charcoal/90">
        <p>
          The answer bank covers more than a thousand French producers across fifteen regions. Entries are editorially compiled and
          are being checked against official sources such as the INAO, the regional interprofessions and producers&apos; own sites.
          Each entry shows its verification status in the Wine Atlas.
        </p>
        <p>
          If you name a genuine producer the game does not recognise, you can ask for a review. A rejected answer is not proof
          that you were wrong: it may mean our database is incomplete.
        </p>
        <p>The Wine Atlas is closed while a daily challenge or a match with friends is in progress.</p>
      </div>

      <div className="mt-14 text-center">
        <Link href="/play/daily" className="inline-block rounded-sm bg-burgundy px-8 py-3 text-sm tracking-[0.18em] uppercase text-ivory hover:bg-burgundy-soft">
          Play today&apos;s challenge
        </Link>
      </div>
    </article>
  );
}
