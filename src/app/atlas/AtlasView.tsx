"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { AtlasResponse, GeoResponse } from "@/lib/api-types";
import { FranceMap, type MapPoint } from "@/components/FranceMap";
import { Tendril } from "@/components/VineyardEngraving";

const TYPES = ["", "Domaine", "Château", "Maison", "Cooperative", "Grower", "Estate"];

export function AtlasView() {
  const [geo, setGeo] = useState<GeoResponse | null>(null);
  const [country, setCountry] = useState("");
  const [region, setRegion] = useState("");
  const [appellation, setAppellation] = useState("");
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const [data, setData] = useState<AtlasResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/geo").then((r) => r.json()).then(setGeo).catch(() => {});
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setLoading(true);
      const p = new URLSearchParams();
      if (q.trim()) p.set("q", q.trim());
      if (country) p.set("country", country);
      if (region) p.set("region", region);
      if (appellation) p.set("appellation", appellation);
      if (type) p.set("type", type);
      fetch(`/api/atlas?${p}`, { signal: ctrl.signal, cache: "no-store" })
        .then((r) => r.json())
        .then((d: AtlasResponse) => setData(d))
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 220);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, country, region, appellation, type]);

  const regionApps = useMemo(() => (geo?.appellations ?? []).filter((a) => !region || a.region === region), [geo, region]);

  const points: MapPoint[] = useMemo(() => {
    if (!geo) return [];
    if (!region) return geo.regions.filter(r => r.country === "France").map((r) => ({ id: r.id, label: r.name, lat: r.lat, lon: r.lon, kind: "region" as const }));
    return regionApps.map((a) => ({ id: a.id, label: a.name, lat: a.lat, lon: a.lon, kind: "appellation" as const }));
  }, [geo, region, regionApps]);

  if (data?.locked) {
    return (
      <div className="mx-auto max-w-xl px-5 py-24 text-center">
        <p className="eyebrow">The atlas is closed</p>
        <h1 className="mt-3 font-display text-4xl text-burgundy">A competition is in progress</h1>
        <p className="mt-4 leading-relaxed text-charcoal/85">
          To keep the daily challenge and private matches fair, the Wine Atlas reopens as soon as you finish your game.
        </p>
        <Link href="/" className="mt-8 inline-block text-sm underline decoration-gold underline-offset-2">Return home</Link>
      </div>
    );
  }

  const selectedRegion = geo?.regions.find((r) => r.id === region);

  const mapCountry = selectedRegion?.country || country || "France";

  return (
    <div className="mx-auto max-w-6xl px-5 pt-10 sm:px-8">
      <header className="text-center">
        <p className="eyebrow">Educational reference</p>
        <h1 className="mt-3 font-display text-5xl text-burgundy">Wine Atlas</h1>
        <p className="mt-3 text-sm text-ink-muted">
          Producer entries are editorially compiled and are being verified against official sources.
        </p>
        <Tendril className="mx-auto mt-5 max-w-xs" />
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <div className="plate p-4">
            <div className="flex items-baseline justify-between">
              <p className="font-display text-2xl">{selectedRegion ? selectedRegion.name : mapCountry === "France" ? "France" : ""}</p>
              {region && (
                <button onClick={() => { setRegion(""); setAppellation(""); }} className="text-xs tracking-[0.12em] uppercase text-forest underline decoration-gold">
                  All regions
                </button>
              )}
            </div>
            {mapCountry === "France" ? <>
            <FranceMap
              points={points}
              highlightId={appellation || null}
              showLabels
              onSelect={(id) => {
                if (!region) setRegion(id);
                else setAppellation((cur) => (cur === id ? "" : id));
              }}
              className="mx-auto mt-2 h-auto w-full max-w-sm lg:max-w-none"
            />
            <p className="mt-1 text-[0.7rem] italic text-ink-muted">Schematic map. Select a region, then an appellation.</p>
            </> : <p className="eyebrow mt-2">{mapCountry}</p>}
          </div>

          {region && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {regionApps.map((a) => (
                <button
                  key={a.id}
                  onClick={() => setAppellation((cur) => (cur === a.id ? "" : a.id))}
                  className={`rounded-sm border px-2.5 py-1 text-[0.8rem] ${appellation === a.id ? "border-burgundy bg-burgundy text-ivory" : "border-gold/50 bg-white/50 hover:border-burgundy"}`}
                >
                  {a.name}
                </button>
              ))}
            </div>
          )}
        </aside>

        <section>
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search producers, communes…"
              className="rounded-sm border border-gold/60 bg-white/70 px-4 py-2.5 focus:border-burgundy focus:outline-none"
              aria-label="Search producers"
            />
            <select value={country} onChange={event => { setCountry(event.target.value); setRegion(""); setAppellation(""); }}
              className="rounded-sm border border-gold/60 bg-white/70 px-3 py-2.5 text-sm" aria-label="Filter by country">
              <option value="">All countries</option>
              {[...new Set(geo?.regions.map(r => r.country))].map(name => <option key={name}>{name}</option>)}
            </select>
            <select
              value={region}
              onChange={(e) => { setRegion(e.target.value); setAppellation(""); }}
              className="rounded-sm border border-gold/60 bg-white/70 px-3 py-2.5 text-sm"
              aria-label="Filter by region"
            >
              <option value="">All regions</option>
              {geo?.regions.filter(r => !country || r.country === country).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-sm border border-gold/60 bg-white/70 px-3 py-2.5 text-sm" aria-label="Filter by producer type">
              {TYPES.map((t) => <option key={t} value={t}>{t || "All types"}</option>)}
            </select>
          </div>
          {appellation && (
            <p className="mt-3 text-sm">
              Appellation: <strong>{geo?.appellations.find((a) => a.id === appellation)?.name}</strong>{" "}
              <button onClick={() => setAppellation("")} className="ml-1 text-xs text-forest underline">clear</button>
            </p>
          )}

          <p className="mt-4 text-xs tracking-[0.14em] uppercase text-ink-muted">
            {loading ? "Searching…" : data ? `${data.total} producer${data.total === 1 ? "" : "s"}` : ""}
            {data && data.total > data.producers.length ? ` · showing ${data.producers.length}` : ""}
          </p>

          <ul className="mt-2 divide-y divide-gold/25 border-y border-gold/30">
            {data?.producers.map((p) => (
              <li key={p.id} className="py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <p className="font-display text-xl">{p.name}</p>
                  <p className="text-xs text-ink-muted">{p.type} · {p.commune}</p>
                </div>
                <p className="mt-0.5 text-sm text-charcoal/80">{p.appellationNames.join(" · ")}</p>
                <p className="mt-1 text-[0.72rem] text-ink-muted">
                  {p.verificationStatus === "verified" ? (
                    <>Verified{p.sourceUrl ? <> · <a className="underline" href={p.sourceUrl} target="_blank" rel="noreferrer">source</a></> : null}</>
                  ) : p.verificationStatus === "disputed" ? (
                    "Under review"
                  ) : (
                    "Editorial entry · awaiting source verification"
                  )}
                </p>
              </li>
            ))}
            {data && data.producers.length === 0 && <li className="py-8 text-center italic text-ink-muted">No producers match.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
