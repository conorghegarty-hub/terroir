import "server-only";
import { loadCatalog, type Producer } from "./catalog";
import { APPELLATIONS, REGIONS, type RegionId } from "./data/appellations";

export const ROUND_LABELS = [
  "The Introduction", "The Enthusiast", "The Collector", "The Connoisseur",
  "The Specialist", "The Sommelier", "The Master",
] as const;

export interface Question {
  id: string;
  kind: "region" | "appellation";
  country: string;
  region: RegionId;
  appellationName: string;
  regionName: string;
  subregion?: string;
  scope?: string;
  difficulty: number;
  lat: number;
  lon: number;
}

const regionNames = new Map(REGIONS.map(region => [region.id, region.name]));
const countries = new Map(REGIONS.map(region => [region.id, region.country ?? "France"]));
const appRegions = new Map(APPELLATIONS.map(app => [app.id, app.region]));

export const QUESTIONS: Question[] = [
  ...REGIONS.map(region => ({
    ...region, id: `region:${region.id}`, kind: "region" as const,
    country: countries.get(region.id)!, region: region.id, appellationName: region.name, regionName: region.name,
    difficulty: region.questionDifficulty,
  })),
  ...APPELLATIONS.map(app => ({
    ...app, id: `app:${app.id}`, kind: "appellation" as const,
    country: countries.get(app.region)!, appellationName: app.name, regionName: regionNames.get(app.region)!,
  })),
];
const byId = new Map(QUESTIONS.map(question => [question.id, question]));

export function getQuestion(id: string): Question {
  const question = byId.get(id);
  if (!question) throw new Error(`Unknown question: ${id}`);
  return question;
}

export function isEligible(producer: Producer, question: Question): boolean {
  if (producer.pending) return false;
  const apps = producer.relationships.filter(item => item.status !== "disputed");
  if (question.kind === "region") {
    return producer.regionsOther.includes(question.region)
      || apps.some(item => appRegions.get(item.appellationId) === question.region);
  }
  return apps.some(item => item.appellationId === question.id.slice(4));
}

export function eligibleProducers(question: Question, catalog = loadCatalog()): Producer[] {
  return catalog.filter(producer => isEligible(producer, question));
}

export function playableQuestions(catalog = loadCatalog()): Question[] {
  return QUESTIONS.filter(question => eligibleProducers(question, catalog).length >= (question.difficulty <= 3 ? 12 : 6));
}

