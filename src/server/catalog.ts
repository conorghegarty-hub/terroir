import "server-only";
import { createHash } from "node:crypto";
import { APPELLATIONS, REGIONS, type RegionId } from "./data/appellations";
import bordeaux from "./data/producers/bordeaux";
import burgundy from "./data/producers/burgundy";
import loire from "./data/producers/loire-alsace-champagne";
import rhone from "./data/producers/rhone-beaujolais";
import south from "./data/producers/south-and-east";
import international from "./data/producers/international";
import franceAdditions from "./data/producers/france-additions";
import international2 from "./data/producers/international-2";
import pending from "./data/producers/pending";
import { normalize } from "@/lib/producer-name";
import type { StoreState } from "./store/types";

const types = { D: "domaine", C: "chateau", M: "maison", V: "cooperative", R: "grower", E: "estate" } as const;
export type Tier = 1 | 2 | 3 | 4 | 5;
export interface Relationship {
  appellationId: string;
  status: "editorial" | "verified" | "disputed";
  sourceUrls: string[];
  verifiedAt: string | null;
}

export interface Producer {
  country: string;
  subregion?: string;
  normalizedName: string;
  officialWebsite: string | null;
  pending: boolean;
  relationships: Relationship[];
  id: string;
  name: string;
  aliases: string[];
  commune: string;
  region: RegionId | null;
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

export type ProducerFields = Omit<Producer, "id" | "region" | "description" | "country" | "subregion" | "normalizedName" | "officialWebsite" | "pending" | "relationships"> &
  Partial<Pick<Producer, "officialWebsite" | "pending" | "relationships">>;
export type CatalogOverlay =
  | { kind: "add"; id: string; producer: ProducerFields }
  | { kind: "edit"; id: string; changes: Partial<ProducerFields> }
  | { kind: "alias"; id: string; alias: string }
  | { kind: "merge"; id: string; into: string }
  | { kind: "relationship"; id: string; relationship: Relationship }
  | { kind: "delete"; id: string };

const appellations = new Map(APPELLATIONS.map(app => [app.id, app]));
const regions = new Map(REGIONS.map(region => [region.id, region]));
export const publicAppellationIds = (producer: Pick<Producer, "relationships" | "appellations">): string[] =>
  producer.relationships?.filter(item => item.status !== "disputed").map(item => item.appellationId) ?? producer.appellations;

export function producerDescription(producer: Pick<Producer, "commune" | "relationships" | "appellations" | "regionsOther">): string {
  const wines = publicAppellationIds(producer).map(id => appellations.get(id)!.name);
  const extras = producer.regionsOther.map(id => regions.get(id)!.name);
  return [
    `Based in ${producer.commune}.`,
    wines.length ? `Produces ${wines.join(", ")}.` : "",
    extras.length ? `Produces other appellation wines in ${extras.join(", ")}.` : "",
  ].filter(Boolean).join(" ");
}

const slug = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/œ/g, "oe").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function materialize(id: string, fields: ProducerFields): Producer {
  const appIds = [...new Set(fields.appellations)].filter(id => !fields.pending || appellations.has(id));
  const otherIds = [...new Set(fields.regionsOther)].filter(id => !fields.pending || regions.has(id));
  const apps = appIds.map(app => appellations.get(app));
  const other = otherIds.map(region => regions.get(region));
  if (apps.includes(undefined) || other.includes(undefined)) throw new Error("Unknown appellation or region");
  const region = apps[0]?.region ?? other[0]?.id;
  if ((!region && !fields.pending) || !fields.name || !fields.commune || !Object.values(types).includes(fields.type)
      || ![1, 2, 3, 4, 5].includes(fields.estimatedTier)) {
    throw new Error("Invalid producer fields");
  }
  const relationships = appIds.map(appellationId =>
    fields.relationships?.find(item => item.appellationId === appellationId) ?? {
      appellationId, status: fields.relationships ? "editorial" as const : fields.verification.status,
      sourceUrls: !fields.relationships && fields.verification.sourceUrl ? [fields.verification.sourceUrl] : [],
      verifiedAt: !fields.relationships ? fields.verification.verifiedAt : null,
    });
  const status = relationships.length && relationships.every(item => item.status === "verified") && !fields.pending
    ? "verified" : relationships.some(item => item.status === "disputed") ? "disputed" : "editorial";
  const description = producerDescription({ ...fields, relationships, appellations: appIds, regionsOther: otherIds });
  return { ...fields, id, region: region ?? null, description, relationships, appellations: appIds, regionsOther: otherIds,
    country: region ? regions.get(region)?.country ?? "France" : "",
    subregion: apps[0]?.subregion, normalizedName: normalize(fields.name),
    pending: fields.pending ?? false, officialWebsite: fields.officialWebsite || null,
    verification: { ...fields.verification, status,
      sourceUrl: relationships.flatMap(item => item.sourceUrls)[0] ?? fields.verification.sourceUrl,
      verifiedAt: status === "verified" ? relationships.map(item => item.verifiedAt).filter(Boolean).sort().at(-1) ?? null : null,
    } };
}

export function parseProducers(sources: Record<string, string>): Producer[] {
  const locations = new Map<string, string>();
  const rows = Object.entries(sources).flatMap(([file, raw]) =>
    raw.split(/\r?\n/).flatMap((line, index) => {
      if (!line.trim() || line.trimStart().startsWith("//")) return [];
      try {
        const columns = line.split("|").map(field => field.trim());
        if (columns.length < 6 || columns.length > 8) throw new Error("Expected six to eight fields");
        const [name, aliases, commune, code, tokens, tier, marker, officialWebsite] = columns;
        if (!/^[1-5]$/.test(tier)) throw new Error("Expected tier 1–5");
        if (marker && marker !== "pending") throw new Error("Invalid verification marker");
        const pending = marker === "pending";
        const ids = pending && (!tokens || tokens === "?") ? [] : tokens.split(",").map(token => token.trim());
        const key = JSON.stringify([normalize(name), normalize(commune)]);
        const previous = locations.get(key);
        if (previous) throw new Error(`Duplicate producer ${name} (first seen at ${previous})`);
        locations.set(key, `${file}:${index + 1}`);
        return [materialize("", {
          name, commune, pending, officialWebsite, aliases: aliases.split(";").map(alias => alias.trim()).filter(Boolean),
          type: types[code as keyof typeof types], estimatedTier: Number(tier) as Tier,
          appellations: ids.filter(id => !id.startsWith("@")),
          regionsOther: ids.filter(id => id.startsWith("@")).map(id => id.slice(1) as RegionId),
          relationships: [],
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

const seed = parseProducers({ bordeaux, burgundy, loire, rhone, south, international, international2, franceAdditions, pending });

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
      case "edit": {
        catalog.set(overlay.id, materialize(overlay.id, { ...current, ...overlay.changes,
          appellations: current.appellations,
          relationships: current.relationships,
          verification: { ...current.verification, note: overlay.changes.verification?.note ?? current.verification.note },
        }));
        break;
      }
      case "alias":
        current.aliases = [...new Set([...current.aliases, overlay.alias])];
        break;
      case "relationship": {
        const relationship = overlay.relationship;
        if (!appellations.has(relationship.appellationId)) throw new Error("Unknown appellation");
        catalog.set(current.id, materialize(current.id, { ...current,
          appellations: [...new Set([...current.appellations, relationship.appellationId])],
          relationships: [...current.relationships.filter(item => item.appellationId !== relationship.appellationId), relationship],
        }));
        break;
      }
      case "merge": {
        const target = catalog.get(overlay.into);
        if (!target || target === current) throw new Error("Invalid merge target");
        catalog.set(target.id, materialize(target.id, {
          ...target,
          relationships: [...target.relationships, ...current.relationships],
          aliases: [...new Set([...target.aliases, current.name, ...current.aliases])],
          appellations: [...new Set([...target.appellations, ...current.appellations])],
          regionsOther: [...new Set([...target.regionsOther, ...current.regionsOther])],
        }));
        catalog.delete(current.id);
        break;
      }
    }
  }
  const producers = [...catalog.values()];
  const seen = new Map<string, string>();
  for (const producer of producers) {
    const key = JSON.stringify([producer.normalizedName, normalize(producer.commune)]);
    const previous = seen.get(key);
    if (previous) throw new Error(`Duplicate producer: ${previous} and ${producer.id}`);
    seen.set(key, producer.id);
  }
  return producers;
}

