import "server-only";
import { createHash } from "node:crypto";
import { APPELLATIONS, REGIONS, type RegionId } from "./data/appellations";
import bordeaux from "./data/producers/bordeaux";
import burgundy from "./data/producers/burgundy";
import loire from "./data/producers/loire-alsace-champagne";
import rhone from "./data/producers/rhone-beaujolais";
import south from "./data/producers/south-and-east";
import type { StoreState } from "./store/types";

const types = { D: "domaine", C: "chateau", M: "maison", V: "cooperative", R: "grower", E: "estate" } as const;
export type Tier = 1 | 2 | 3 | 4 | 5;
export interface Producer {
  id: string;
  name: string;
  aliases: string[];
  commune: string;
  region: RegionId;
  appellations: string[];
  regionsOther: RegionId[];
  type: typeof types[keyof typeof types];
  description: string;
  estimatedTier: Tier;
  verification: {
    status: "editorial" | "verified" | "disputed";
    sourceUrl: string | null;
    verifiedAt: string | null;
    note: string;
  };
}

export type ProducerFields = Omit<Producer, "id" | "region" | "description">;
export type CatalogOverlay =
  | { kind: "add"; id: string; producer: ProducerFields }
  | { kind: "edit"; id: string; changes: Partial<ProducerFields> }
  | { kind: "alias"; id: string; alias: string }
  | { kind: "merge"; id: string; into: string }
  | { kind: "delete"; id: string };

const appellations = new Map(APPELLATIONS.map(app => [app.id, app]));
const regions = new Map(REGIONS.map(region => [region.id, region]));
const slug = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/œ/g, "oe").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function materialize(id: string, fields: ProducerFields): Producer {
  const apps = fields.appellations.map(app => appellations.get(app));
  const other = fields.regionsOther.map(region => regions.get(region));
  if (apps.includes(undefined) || other.includes(undefined)) throw new Error("Unknown appellation or region");
  const region = apps[0]?.region ?? other[0]?.id;
  if (!region || !fields.name || !fields.commune || !Object.values(types).includes(fields.type)
      || ![1, 2, 3, 4, 5].includes(fields.estimatedTier)) {
    throw new Error("Invalid producer fields");
  }
  const wines = apps.map(app => app!.name);
  const extras = other.map(item => item!.name);
  const description = [
    `Based in ${fields.commune}.`,
    wines.length ? `Produces ${wines.join(", ")}.` : "",
    extras.length ? `Produces other appellation wines in ${extras.join(", ")}.` : "",
  ].filter(Boolean).join(" ");
  return { ...fields, id, region, description };
}

export function parseProducers(sources: Record<string, string>): Producer[] {
  const rows = Object.entries(sources).flatMap(([file, raw]) =>
    raw.split(/\r?\n/).flatMap((line, index) => {
      if (!line.trim() || line.trimStart().startsWith("//")) return [];
      try {
        const columns = line.split("|").map(field => field.trim());
        if (columns.length !== 6) throw new Error("Expected six fields");
        const [name, aliases, commune, code, tokens, tier] = columns;
        if (!/^[1-5]$/.test(tier)) throw new Error("Expected tier 1–5");
        const ids = tokens.split(",").map(token => token.trim());
        return [materialize("", {
          name, commune, aliases: aliases.split(";").map(alias => alias.trim()).filter(Boolean),
          type: types[code as keyof typeof types], estimatedTier: Number(tier) as Tier,
          appellations: ids.filter(id => !id.startsWith("@")),
          regionsOther: ids.filter(id => id.startsWith("@")).map(id => id.slice(1) as RegionId),
          verification: { status: "editorial", sourceUrl: null, verifiedAt: null,
            note: "Compiled from specialist knowledge; awaiting source verification." },
        })];
      } catch (error) {
        throw new Error(`${file}:${index + 1}: ${(error as Error).message}`);
      }
    }));
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(slug(row.name), (counts.get(slug(row.name)) ?? 0) + 1);
  const used = new Set<string>();
  return rows.map(row => {
    const base = slug(row.name);
    const preferred = counts.get(base) === 1 ? base : `${base}-${slug(row.commune)}`;
    const hash = createHash("sha256").update(JSON.stringify(row)).digest("hex").slice(0, 10);
    let id = preferred;
    for (let suffix = 1; used.has(id) || (id !== base && counts.get(id) === 1); suffix++) {
      id = `${preferred}-${hash}-${suffix}`;
    }
    used.add(id);
    return { ...row, id };
  });
}

const seed = parseProducers({ bordeaux, burgundy, loire, rhone, south });

export function loadCatalog(state?: Pick<StoreState, "overlays">): Producer[] {
  const catalog = new Map(seed.map(producer => [producer.id, structuredClone(producer)]));
  for (const overlay of state?.overlays ?? []) {
    const current = catalog.get(overlay.id);
    if (overlay.kind === "add") {
      if (current) throw new Error(`Producer already exists: ${overlay.id}`);
      catalog.set(overlay.id, materialize(overlay.id, overlay.producer));
      continue;
    }
    if (!current) throw new Error(`Unknown producer: ${overlay.id}`);
    switch (overlay.kind) {
      case "delete":
        catalog.delete(overlay.id);
        break;
      case "edit":
        catalog.set(overlay.id, materialize(overlay.id, { ...current, ...overlay.changes }));
        break;
      case "alias":
        current.aliases = [...new Set([...current.aliases, overlay.alias])];
        break;
      case "merge": {
        const target = catalog.get(overlay.into);
        if (!target || target === current) throw new Error("Invalid merge target");
        catalog.set(target.id, materialize(target.id, {
          ...target,
          aliases: [...new Set([...target.aliases, current.name, ...current.aliases])],
          appellations: [...new Set([...target.appellations, ...current.appellations])],
          regionsOther: [...new Set([...target.regionsOther, ...current.regionsOther])],
        }));
        catalog.delete(current.id);
        break;
      }
    }
  }
  return [...catalog.values()];
}

