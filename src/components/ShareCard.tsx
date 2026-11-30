"use client";

import { useRef, useState } from "react";
import type { ResultsResponse } from "@/lib/api-types";
import { tierByLevel } from "@/lib/tiers";

/** Spoiler-free share card with one rarity seal per round. Exports as text or a PNG. */
export function ShareCard({ data }: { data: ResultsResponse }) {
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data.shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  };

  const download = async () => {
    const c = canvasRef.current ?? document.createElement("canvas");
    const W = 1080;
    const H = 1080;
    c.width = W;
    c.height = H;
    const g = c.getContext("2d")!;
    await document.fonts?.ready;
    const serif = getComputedStyle(document.documentElement).getPropertyValue("--font-cormorant") || "Georgia";
    const sans = getComputedStyle(document.documentElement).getPropertyValue("--font-inter") || "sans-serif";

    g.fillStyle = "#F7F2E8";
    g.fillRect(0, 0, W, H);
    g.strokeStyle = "#B39A64";
    g.lineWidth = 2;
    g.strokeRect(48, 48, W - 96, H - 96);
    g.lineWidth = 1;
    g.strokeRect(62, 62, W - 124, H - 124);

    g.textAlign = "center";
    g.fillStyle = "#451C2B";
    g.font = `500 112px ${serif}`;
    g.letterSpacing = "30px";
    g.fillText("TERROIR", W / 2 + 15, 250);
    g.letterSpacing = "6px";
    g.font = `400 24px ${sans}`;
    g.fillStyle = "#243D32";
    g.fillText("THE ART OF KNOWING WINE", W / 2, 300);
    g.letterSpacing = "0px";

    const label = data.mode === "daily" ? `Daily Challenge No. ${data.challengeNumber}` : "Practice";
    g.font = `italic 400 40px ${serif}`;
    g.fillStyle = "#252525";
    g.fillText(label, W / 2, 400);

    g.font = `500 220px ${serif}`;
    g.fillStyle = "#451C2B";
    g.fillText(String(data.totalScore), W / 2, 620);
    g.font = `400 26px ${sans}`;
    g.fillStyle = "#5D5650";
    g.letterSpacing = "6px";
    g.fillText(`OUT OF ${data.rounds.length * 100}`, W / 2, 670);
    g.letterSpacing = "0px";

    const r = 46;
    const gap = 22;
    const total = data.rounds.length * (2 * r) + Math.max(0, data.rounds.length - 1) * gap;
    let x = (W - total) / 2 + r;
    for (const round of data.rounds) {
      const lvl = round.points > 0 ? round.tierLevel : null;
      g.beginPath();
      g.arc(x, 790, r, 0, Math.PI * 2);
      if (lvl) {
        const t = tierByLevel(lvl);
        g.fillStyle = t.level === 5 ? "#451C2B" : "#F7F2E8";
        g.fill();
        g.strokeStyle = t.ink;
        g.lineWidth = 3;
        g.stroke();
        g.fillStyle = t.level === 5 ? "#D8C9A3" : t.ink;
        g.font = `600 ${t.numeral.length > 2 ? 30 : 36}px ${serif}`;
        g.fillText(t.numeral, x, 802);
      } else {
        g.setLineDash([6, 6]);
        g.strokeStyle = "#B39A64";
        g.lineWidth = 2;
        g.stroke();
        g.setLineDash([]);
      }
      x += 2 * r + gap;
    }

    g.font = `italic 400 46px ${serif}`;
    g.fillStyle = "#252525";
    g.fillText(data.title, W / 2, 920);

    const url = c.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `terroir-${data.challengeNumber ?? "practice"}.png`;
    a.click();
  };

  return (
    <section className="mt-12 plate px-6 py-6 text-center">
      <p className="eyebrow">Share without spoiling</p>
      <pre className="mx-auto mt-4 inline-block whitespace-pre-wrap text-left font-sans text-sm leading-relaxed text-charcoal">{data.shareText}</pre>
      <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
        <button onClick={copy} className="rounded-sm border border-burgundy px-6 py-2.5 text-xs tracking-[0.16em] uppercase text-burgundy">
          {copied ? "Copied" : "Copy text"}
        </button>
        <button onClick={download} className="rounded-sm border border-forest px-6 py-2.5 text-xs tracking-[0.16em] uppercase text-forest">
          Download card
        </button>
      </div>
      <canvas ref={canvasRef} className="hidden" />
    </section>
  );
}
