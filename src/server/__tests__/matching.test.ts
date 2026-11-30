import { describe, expect, it } from "vitest";
import { loadCatalog, parseProducers } from "../catalog";
import { generateChallenge, generateDaily } from "../challenges";
import { createMatcher, identify, validate } from "../matcher";
import { atlas } from "../public-api";
import { getQuestion, isEligible } from "../questions";
import { buildSnapshot, scoreProducer, smoothedShare } from "../rarity";
import { emptyState } from "../store/types";
import { suggest } from "../suggestions";

describe("producer identification", () => {
  it.each([
    ["DRC", "Domaine de la Romanée-Conti"],
    ["Armand Rouseau", "Domaine Armand Rousseau"],
    ["Chateau Margaux", "Château Margaux"],
    ["George Roumier", "Domaine Georges Roumier"],
    ["JF Mugnier", "Domaine Jacques-Frédéric Mugnier"],
    ["Coche Dury", "Domaine Coche-Dury"],
    ["JJ Prum", "Joh. Jos. Prüm"],
    ["Comte Lafon", "Domaine des Comtes Lafon"],
    ["Lopez Heredia", "R. López de Heredia Viña Tondonia"],
    ["Rousseau Armand", "Domaine Armand Rousseau"],
    ["Lafon Rochet", "Château Lafon-Rochet"],
    ["Gaja", "Gaja"],
    ["Vega Sicilia", "Vega Sicilia"],
    ["Egon Muller", "Egon Müller"],
    ["Jaboulet", "Paul Jaboulet Aîné"],
  ])("identifies %s as %s", (input, name) => {
    expect(identify(input).best?.producer.name).toBe(name);
  });

  it("reports partial, ambiguous and unrecognised answers", () => {
    const [producer] = parseProducers({ test: "Estate Long Unique Family | | Village | E | margaux | 2" });
    expect(createMatcher([producer]).identify("Unique Family").status).toBe("partial");
    expect(identify("Lafon").status).toBe("ambiguous");
    expect(identify("zzqx").status).toBe("unrecognised");
  });

  it("derives international geography and keeps daily questions French", () => {
    const state = emptyState();
    expect(identify("Gaja").best?.producer.country).toBe("Italy");
    expect(generateDaily("2026-12-01", state).questions.every(id => getQuestion(id).country === "France")).toBe(true);
    for (const mode of ["practice", "expert"] as const) {
      const countries = new Set(Array.from({ length: 10 }, (_, seed) =>
        generateChallenge(state, mode, { seed: String(seed) }).questions.map(id => getQuestion(id).country)).flat());
      expect(countries.size).toBeGreaterThan(1);
    }
  });

  it("excludes pending producers and disputed relationships from the relevant surfaces", () => {
    const state = emptyState();
    const [pending] = parseProducers({ test: "Estate Pending | | Village | E | ? | 2 | pending | https://example.com" });
    expect(pending).toMatchObject({ officialWebsite: "https://example.com", pending: true, relationships: [] });
    state.overlays.push({ kind: "add", id: pending.id, producer: pending });
    state.overlays.push({ kind: "relationship", id: "chateau-margaux",
      relationship: { appellationId: "margaux", status: "disputed", sourceUrls: [], verifiedAt: null } });
    const catalog = loadCatalog(state);
    const matcher = createMatcher(catalog);
    expect(matcher.identify(pending.name).status).toBe("unrecognised");
    expect(isEligible(pending, getQuestion("app:margaux"))).toBe(false);
    expect(atlas(state, new URLSearchParams({ q: pending.name })).total).toBe(0);
    expect(matcher.validate("chateau-margaux", "app:margaux")).toBe(false);
  });

  it("reports both source lines when a normalized name and commune collide", () => {
    expect(() => parseProducers({
      first: "\nChâteau Exemple | | Village | C | margaux | 2",
      second: "Chateau Exemple | | village | C | margaux | 2",
    })).toThrow(/second:1:.*first:2/);
  });

  it("uses smoothed shares and scores aliases by producer ID", () => {
    expect(smoothedShare(10, 50, 1)).toBeCloseTo(15 / 70);
    expect(smoothedShare(0, 50, 5)).toBeCloseTo(0.1 / 70);
    const snapshot = buildSnapshot(emptyState(), "app:vosne-romanee", 100);
    const short = identify("DRC").best!.producer;
    const long = identify("Domaine de la Romanée-Conti").best!.producer;
    expect(validate(short.id, snapshot.questionId)).toBe(true);
    expect(short.id).toBe(long.id);
    expect(scoreProducer(short, snapshot).points).toBe(scoreProducer(long, snapshot).points);
  });

  it("searches 10,000 indexed synthetic producers in under 5 ms per fuzzy query on average", () => {
    const template = loadCatalog()[0];
    const catalog = Array.from({ length: 10_000 }, (_, i) => {
      const code = String.fromCharCode(97 + Math.floor(i / 676), 97 + Math.floor(i / 26) % 26, 97 + i % 26);
      return { ...template, id: String(i), name: `Domaine ${code}vernon Estate`, aliases: [] };
    });
    const matcher = createMatcher(catalog);
    const queries = catalog.slice(0, 100).map(item => item.name.replace("vernon", "veron"));
    expect(matcher.identify(queries[0]).best?.producer.id).toBe("0");
    for (const query of queries) matcher.identify(query);
    const start = performance.now();
    for (const query of queries) matcher.identify(query);
    expect((performance.now() - start) / queries.length).toBeLessThan(5);
  });
});

describe("suggestion rules", () => {
  const state = emptyState();

  it.each(["daily", "room", "regional", "expert"] as const)("limits %s suggestions to close spellings", mode => {
    expect(suggest(state, { mode }, "Ar")).toEqual({});
    expect(suggest(state, { mode }, "Arm")).toEqual({});
    expect(suggest(state, { mode }, "Arman")).toEqual({});
    expect(suggest(state, { mode }, "Armand Rouseau")).toEqual({ suggestions: ["Domaine Armand Rousseau"] });
    expect(suggest(state, { mode }, "Lafon")).toEqual({ hint: "Keep typing, several producers match." });
  });

  it("allows up to five learning mode suggestions and rejects two-letter searches", () => {
    const practice = { mode: "practice", assisted: true } as const;
    expect(suggest(state, practice, "Ar")).toEqual({});
    expect(suggest(state, practice, "Arm").suggestions).toContain("Domaine Armand Rousseau");
    expect(suggest(state, practice, "cha").suggestions).toHaveLength(5);
  });
});
