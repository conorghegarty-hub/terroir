"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const NAV = [
  { href: "/how-to-play", label: "How to Play" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/atlas", label: "Wine Atlas" },
  { href: "/statistics", label: "Statistics" },
];

export function SiteHeader() {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  // During competitive play the navigation is reduced to the wordmark so the atlas is out of reach.
  const competitive = pathname.startsWith("/play/daily") || /^\/rooms\/[^/]+/.test(pathname);
  const isHome = pathname === "/";

  return (
    <header className="w-full border-b border-gold/30">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3 sm:px-8">
        <Link href="/" className="font-display text-xl tracking-[0.32em] text-burgundy" aria-label="TERROIR home">
          {isHome ? <span className="opacity-0 sm:opacity-100">TERROIR</span> : "TERROIR"}
        </Link>

        {competitive ? (
          <span className="eyebrow text-ink-muted">Competition in progress</span>
        ) : (
          <>
            <nav className="hidden gap-8 sm:flex" aria-label="Main">
              {NAV.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  className={`text-[0.8rem] tracking-[0.08em] transition-colors hover:text-burgundy ${
                    pathname.startsWith(n.href) ? "text-burgundy underline decoration-gold underline-offset-[6px]" : "text-charcoal/80"
                  }`}
                >
                  {n.label}
                </Link>
              ))}
            </nav>
            <button
              type="button"
              className="sm:hidden text-[0.75rem] tracking-[0.2em] uppercase text-charcoal/80 border border-gold/50 px-3 py-1.5 rounded-sm"
              aria-expanded={open}
              aria-controls="mobile-nav"
              onClick={() => setOpen((o) => !o)}
            >
              {open ? "Close" : "Menu"}
            </button>
          </>
        )}
      </div>
      {open && !competitive && (
        <nav id="mobile-nav" className="sm:hidden border-t border-gold/30 px-5 py-2" aria-label="Main">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className="block py-2.5 font-display text-lg text-burgundy">
              {n.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
