import "server-only";
import { loadCatalog, type Producer } from "./catalog";
import { getQuestion, isEligible } from "./questions";

import { letterCount, normalize } from "@/lib/producer-name";
export { normalize };

export function stripPrefixes(key: string): string {
  return key.replace(/^(?:(?:domaines?|dom|chateau|ch|maison|champagne|caves?|famille|les vignobles|vignobles|earl|gaec|scea|bodegas?|tenuta|weingut|quinta|cantina|azienda agricola) )+/, "");
}

function keys(key: string): string[] {
  const stripped = stripPrefixes(key);
  const suffix = / (?:pere et fils|et fils|freres|et filles|fils)$/;
  return [...new Set([key, stripped, key.replace(suffix, ""), stripped.replace(suffix, "")])].filter(Boolean);
}

export function damerauLevenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const limit = a.length + b.length;
  const distances = Array.from({ length: a.length + 2 }, () => Array<number>(b.length + 2).fill(0));
  distances[0][0] = limit;
  for (let i = 0; i <= a.length; i++) {
    distances[i + 1][0] = limit;
    distances[i + 1][1] = i;
  }
  for (let j = 0; j <= b.length; j++) {
    distances[0][j + 1] = limit;
    distances[1][j + 1] = j;
  }
  const lastRow = new Map<string, number>();
  for (let i = 1; i <= a.length; i++) {
    let lastColumn = 0;
    for (let j = 1; j <= b.length; j++) {
      const row = lastRow.get(b[j - 1]) ?? 0;
      const column = lastColumn;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      if (!cost) lastColumn = j;
      distances[i + 1][j + 1] = Math.min(
        distances[i][j] + cost, distances[i + 1][j] + 1, distances[i][j + 1] + 1,
        distances[row][column] + i - row + j - column - 1,
      );
    }
    lastRow.set(a[i - 1], i);
  }
  return distances[a.length + 1][b.length + 1];
}

type MatchedVia = "exact" | "alias" | "fuzzy";
type Candidate = { producer: Producer; via: MatchedVia };
type Scored = Candidate & { confidence: number; key: string; shortcut?: boolean; partial?: boolean };
export type MatchResult =
  | { outcome: "invalid" | "unrecognised" }
  | { outcome: "correct" | "wrong_appellation"; producer: Producer; matchedVia: MatchedVia }
  | { outcome: "ambiguous"; candidates: { id: string; name: string; commune: string }[]; matchedVia: MatchedVia };

// The seed uses Lafon as an alias, but the unqualified surname is intentionally ambiguous.
const ambiguousAliases = new Set(["lafon"]);
const particles = /^(?:des|de|du|la|le)$/;
const significant = (value: string) => value.split(" ").filter(token => !particles.test(token));
const tokenSet = (value: string) => [...new Set(value.split(" "))].sort().join(" ");
const particleKey = (value: string) => significant(value).map(token =>
  token.length >= 5 && /[^s]s$/.test(token) ? token.slice(0, -1) : token).join(" ");
const phonetic = (value: string) => value.split(" ").map(token => token
  .replace(/ph/g, "f").replace(/qu|c(?=[aou])/g, "k")
  .replace(/ue/g, "u").replace(/oe/g, "o").replace(/ae/g, "a")
  .replace(/(.)\1+/g, "$1").replace(/y/g, "i").replace(/(?<=.)h/g, "")
  .replace(/(?<=.{3})[stdxz]$/, "")).join(" ");

function add<T>(index: Map<string, Set<T>>, key: string, value: T) {
  if (!key) return;
  const bucket = index.get(key);
  if (bucket) bucket.add(value);
  else index.set(key, new Set([value]));
}

export function buildKeyIndex(catalog: Producer[]) {
  const index = new Map<string, Map<string, Candidate>>();
  for (const producer of catalog) {
    if (producer.pending) continue;
    for (const [i, name] of [producer.name, ...producer.aliases].entries()) {
      for (const key of keys(normalize(name))) {
        const bucket = index.get(key) ?? new Map();
        if (!bucket.has(producer.id)) bucket.set(producer.id, { producer, via: i ? "alias" : "exact" });
        index.set(key, bucket);
      }
    }
  }
  return index;
}

function deletionKeys(token: string): Set<string> {
  const keys = new Set([token]);
  for (let i = 0; i < token.length; i++) keys.add(token.slice(0, i) + token.slice(i + 1));
  return keys;
}

const grams = (value: string) => {
  const padded = "^" + value + "$";
  return new Set(Array.from({ length: padded.length - 2 }, (_, i) => padded.slice(i, i + 3)));
};

export function createMatcher(catalog = loadCatalog()) {
  const index = buildKeyIndex(catalog);
  const variants = new Map<string, Set<Scored>>();
  const trigrams = new Map<string, Set<string>>();
  const firstTokens = new Map<string, Set<string>>();
  const sounds = new Map<string, Set<string>>();
  const tokens = new Map<string, Set<Producer>>();
  const prefixes = new Map<string, Set<Producer>>();
  const byId = new Map(catalog.map(producer => [producer.id, producer]));

  for (const [key, matches] of index) {
    for (const match of matches.values()) for (let i = 3; i <= key.length; i++) {
      const prefix = key.slice(0, i);
      if ((prefixes.get(prefix)?.size ?? 0) < 5) add(prefixes, prefix, match.producer);
    }
    if (key !== stripPrefixes(key)) continue;
    const words = key.split(" ");
    for (const match of matches.values()) {
      add(variants, tokenSet(key), { ...match, key, confidence: 0.99 });
      add(variants, particleKey(key), { ...match, key, confidence: 0.96 });
      if (words.length >= 3 && !words.slice(0, -1).some(word => particles.test(word))) {
        const abbreviation = words.slice(0, -1).map(word => word[0]).join("") + " " + words.at(-1);
        add(variants, abbreviation, { ...match, key, confidence: 0.99, shortcut: true });
      }
    }
    for (const signature of deletionKeys(words[0])) add(firstTokens, signature, key);
    for (const gram of grams(key)) add(trigrams, gram, key);
    add(sounds, phonetic(key), key);
  }
  for (const producer of byId.values()) {
    if (!producer.pending) for (const token of significant(stripPrefixes(normalize(producer.name)))) {
      add(tokens, token, producer);
    }
  }

  function identify(input: string) {
    const normalized = normalize(input);
    const scores = new Map<string, Scored>();
    const record = (candidate: Scored) => {
      const current = scores.get(candidate.producer.id);
      if (!current || candidate.confidence > current.confidence ||
        (candidate.confidence === current.confidence && (candidate.shortcut || candidate.key.length < current.key.length))) {
        scores.set(candidate.producer.id, candidate);
      }
    };
    const valid = normalized.length >= 3 && normalized.length <= 200;
    if (valid) for (const key of keys(normalized)) {
      for (const match of index.get(key)?.values() ?? []) {
        if (ambiguousAliases.has(key) && match.via === "alias") continue;
        record({ ...match, key, confidence: 1, shortcut: match.via === "alias" });
      }
      const bare = stripPrefixes(key);
      for (const variant of new Set([bare, tokenSet(bare), particleKey(bare)])) {
        for (const match of variants.get(variant) ?? []) {
          if (!ambiguousAliases.has(variant) || match.via !== "alias") record(match);
        }
      }
    }
    const bare = stripPrefixes(normalized);
    if (valid && !scores.size && letterCount(bare) >= 5) {
      const words = [...new Set(significant(bare))];
      const empty = new Set<Producer>();
      const postings = words.map(word => tokens.get(word) ?? empty).sort((a, b) => a.size - b.size);
      for (const producer of postings[0] ?? []) {
        if (!postings.every(bucket => bucket.has(producer))) continue;
        const key = stripPrefixes(normalize(producer.name));
        if (new Set(significant(key)).size > words.length) {
          record({ producer, key, via: "fuzzy", confidence: 0.7, partial: true });
        }
      }
    }
    const ambiguousPartial = [...scores.values()].filter(match => match.partial).length > 1;
    if (valid && !ambiguousPartial) {
      const first = bare.split(" ")[0];
      const overlap = new Map<string, number>();
      const signatures = [...deletionKeys(first)];
      const firstBuckets = signatures.flatMap(signature => {
        const bucket = firstTokens.get(signature);
        return bucket ? [bucket] : [];
      });
      const gramBuckets = [...grams(bare)].flatMap(gram => {
        const bucket = trigrams.get(gram);
        return bucket ? [bucket] : [];
      });
      const plausibleCount = firstBuckets.reduce((sum, bucket) => sum + bucket.size, 0);
      if (plausibleCount <= 1024) {
        for (const bucket of firstBuckets) for (const key of bucket) {
          if (!overlap.has(key) && Math.abs(bare.length - key.length) <= 3) {
            overlap.set(key, gramBuckets.reduce((count, grams) => count + Number(grams.has(key)), 0));
          }
        }
      } else {
        for (const bucket of gramBuckets.sort((a, b) => a.size - b.size)) {
          // Once selective grams have found enough candidates, shared suffixes add mostly noise.
          if (overlap.size && bucket.size > 1024) break;
          for (const key of bucket) {
            if (Math.abs(bare.length - key.length) <= 3 && firstBuckets.some(first => first.has(key))) {
              overlap.set(key, (overlap.get(key) ?? 0) + 1);
            }
          }
        }
      }
      const sound = phonetic(bare);
      const phoneticKeys = sounds.get(sound) ?? new Set<string>();
      const shortlist = [...overlap].sort((a, b) => b[1] - a[1]).slice(0, 64).map(([key]) => key);
      for (const key of new Set([...shortlist, ...phoneticKeys])) {
        if (key === bare || key.startsWith(bare) || bare.startsWith(key + " ")) continue;
        const keyFirst = key.split(" ")[0];
        const givenDistance = damerauLevenshtein(first, keyFirst);
        if (givenDistance > 1 && (!phoneticKeys.has(key) || phonetic(first) !== phonetic(keyFirst))) continue;
        const threshold = key.length < 5 ? 0 : key.length < 9 ? 1 : key.length < 15 ? 2 : 3;
        const distance = damerauLevenshtein(bare, key);
        const sameSound = phoneticKeys.has(key) && distance <= Math.max(2, key.length / 4);
        const givenName = givenDistance === 1 && bare.includes(" ") && key.includes(" ")
          && bare.slice(first.length) === key.slice(keyFirst.length);
        if (distance > threshold && !sameSound && !givenName) continue;
        const confidence = Math.max(0, 1 - distance / Math.max(bare.length, key.length));
        for (const match of index.get(key)!.values()) record({ ...match, via: "fuzzy", key, confidence });
      }
    }
    const candidates = [...scores.values()].sort((a, b) => b.confidence - a.confidence);
    const best = candidates[0];
    const confidence = best?.confidence ?? 0;
    const margin = confidence - (candidates[1]?.confidence ?? 0);
    const status = !valid ? "invalid" : !best ? "unrecognised" : margin === 0 ? "ambiguous"
      : best.partial ? "partial" : "matched";
    return { status, best, candidates, confidence, margin } as const;
  }

  function validate(producerId: string, questionId: string) {
    const producer = byId.get(producerId);
    return Boolean(producer && isEligible(producer, getQuestion(questionId)));
  }

  function match(input: string, questionId: string): MatchResult {
    const result = identify(input);
    if (result.status === "invalid" || result.status === "unrecognised") return { outcome: result.status };
    let matches = result.candidates.filter(item => item.confidence === result.confidence);
    if (matches.length > 1 && result.confidence === 1) {
      const eligible = matches.filter(item => validate(item.producer.id, questionId));
      if (eligible.length) matches = eligible;
    }
    const [{ producer, via }] = matches;
    if (matches.length > 1) return { outcome: "ambiguous", matchedVia: via, candidates: matches.slice(0, 4)
      .map(({ producer: { id, name, commune } }) => ({ id, name, commune })) };
    return { outcome: validate(producer.id, questionId) ? "correct" : "wrong_appellation", producer, matchedVia: via };
  }

  return Object.assign(match, { identify, validate, getProducer: (id: string) => {
    const producer = byId.get(id);
    return producer?.pending ? undefined : producer;
  }, prefix: (input: string) =>
    [...(prefixes.get(stripPrefixes(normalize(input))) ?? [])] });
}

const seedMatcher = createMatcher();
export const identify = seedMatcher.identify;
export const validate = seedMatcher.validate;

let version: string | undefined;
let current = seedMatcher;
export function matcherFor(state: NonNullable<Parameters<typeof loadCatalog>[0]>) {
  const next = JSON.stringify(state.overlays);
  if (version !== next) {
    current = state.overlays.length ? createMatcher(loadCatalog(state)) : seedMatcher;
    version = next;
  }
  return current;
}
