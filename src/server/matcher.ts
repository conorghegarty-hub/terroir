import "server-only";
import { loadCatalog, type Producer } from "./catalog";
import { getQuestion, isEligible } from "./questions";

export function normalize(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/&/g, " et ").replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\bst\b/g, "saint").replace(/\bste\b/g, "sainte").trim();
}

export function stripPrefixes(key: string): string {
  return key.replace(/^(?:(?:domaines?|dom|chateau|ch|maison|champagne|caves?|famille|les vignobles|vignobles|earl|gaec|scea) )+/, "");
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
export type MatchResult =
  | { outcome: "invalid" | "unrecognised" }
  | { outcome: "correct" | "wrong_appellation"; producer: Producer; matchedVia: MatchedVia }
  | { outcome: "ambiguous"; candidates: { id: string; name: string; commune: string }[]; matchedVia: MatchedVia };

export function buildKeyIndex(catalog: Producer[]) {
  const index = new Map<string, Map<string, Candidate>>();
  for (const producer of catalog) {
    for (const [indexInNames, name] of [producer.name, ...producer.aliases].entries()) {
      for (const key of keys(normalize(name))) {
        const bucket = index.get(key) ?? new Map();
        if (!bucket.has(producer.id)) {
          bucket.set(producer.id, { producer, via: indexInNames ? "alias" : "exact" });
        }
        index.set(key, bucket);
      }
    }
  }
  return index;
}

const tokenSet = (value: string) => [...new Set(value.split(" "))].sort().join(" ");

export function createMatcher(catalog = loadCatalog()) {
  const index = buildKeyIndex(catalog);
  return (input: string, questionId: string): MatchResult => {
    const normalized = normalize(input);
    if (normalized.length < 3 || normalized.length > 200) return { outcome: "invalid" };
    const question = getQuestion(questionId);
    const eligible = ({ producer }: Candidate) => isEligible(producer, question);
    const resolve = (matches: Candidate[]): MatchResult => {
      if (!matches.length) return { outcome: "unrecognised" };
      const [{ producer, via }] = matches;
      if (matches.length > 1) {
        return { outcome: "ambiguous", matchedVia: via, candidates: matches.slice(0, 4)
          .map(({ producer: { id, name, commune } }) => ({ id, name, commune })) };
      }
      return { outcome: isEligible(producer, question) ? "correct" : "wrong_appellation",
        producer, matchedVia: via };
    };

    const exact = new Map<string, Candidate>();
    const inputKeys = keys(normalized);
    for (const inputKey of inputKeys) {
      for (const [id, match] of index.get(inputKey) ?? []) {
        if (!exact.has(id) || match.via === "exact") exact.set(id, match);
      }
    }
    if (exact.size) {
      const candidates = [...exact.values()];
      const inScope = candidates.filter(eligible);
      return resolve(inScope.length ? inScope : candidates);
    }

    const bareInputs = [...new Set(inputKeys.map(stripPrefixes))];
    let best = Infinity;
    const fuzzy = new Map<string, Candidate>();
    for (const [key, matches] of index) {
      const bareKey = stripPrefixes(key);
      const threshold = bareKey.length < 5 ? 0 : bareKey.length < 9 ? 1 : bareKey.length < 15 ? 2 : 3;
      for (const bareInput of bareInputs) {
        const reordered = tokenSet(bareInput) === tokenSet(bareKey);
        if (!reordered && Math.abs(bareInput.length - bareKey.length) > threshold) continue;
        const distance = reordered ? 0 : damerauLevenshtein(bareInput, bareKey);
        if (distance > threshold || distance > best) continue;
        if (!reordered && damerauLevenshtein(bareInput.split(" ")[0], bareKey.split(" ")[0]) > 1) continue;
        if (distance < best) fuzzy.clear();
        best = distance;
        for (const [id, match] of matches) fuzzy.set(id, { ...match, via: "fuzzy" });
      }
    }
    return resolve([...fuzzy.values()]);
  };
}

