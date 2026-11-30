import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-16 w-full border-t border-gold/30">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-[0.75rem] text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p className="font-display text-sm italic">Great knowledge lies beyond the famous names.</p>
        <p className="max-w-xl leading-relaxed">
          Producer entries are editorially compiled and are being verified against official sources. Rarity is estimated until
          enough real player answers exist. <Link href="/how-to-play#data" className="underline decoration-gold underline-offset-2">About the data</Link>
        </p>
      </div>
    </footer>
  );
}
