import "server-only";
import { letterCount } from "@/lib/producer-name";
import type { SuggestResponse } from "@/lib/api-types";
import type { GameSession } from "./game";
import { matcherFor } from "./matcher";
import type { StoreState } from "./store/types";

const windowMs = 10_000;
const windows = new Map<string, number[]>();
let lastCleanup = 0;
// Ranked modes: a name typed left-to-right is a prefix of the full name, so a blanket prefix ban
// suppressed nearly every suggestion. Allow a prefix once it covers ≥ 60% of the name; short
// openings such as "Arm" or "Chat" still return nothing, so the catalogue cannot be fished.
const PREFIX_MIN_COVERAGE = 0.6;
const allowRankedFuzzyKey = (input: string, key: string) =>
  !(key.startsWith(input) && input.length / key.length < PREFIX_MIN_COVERAGE) && !input.startsWith(key + " ");

export function allowSuggestions(player: string, ip: string | undefined, now: number): boolean {
  if (now - lastCleanup >= windowMs) {
    for (const [key, times] of windows) if (times.at(-1)! <= now - windowMs) windows.delete(key);
    lastCleanup = now;
  }
  const limits: [string, number][] = [[`player:${player}`, 30]];
  if (ip) limits.push([`ip:${ip}`, 120]);
  const active = limits.map(([key, limit]) => ({
    key, limit, times: (windows.get(key) ?? []).filter(time => time > now - windowMs),
  }));
  if (active.some(({ times, limit }) => times.length >= limit)) return false;
  for (const { key, times } of active) windows.set(key, [...times, now]);
  return true;
}

export function suggest(state: StoreState, session: Pick<GameSession, "mode" | "assisted">, input: string): SuggestResponse {
  const assisted = session.mode === "practice" && session.assisted;
  // Practice without learning mode gets the same strict single correction as ranked modes.
  if (letterCount(input) < (assisted ? 3 : 5)) return {};
  const matcher = matcherFor(state);
  const result = matcher.identify(input, assisted ? undefined : allowRankedFuzzyKey);
  if (assisted) {
    const unique = new Map([...result.candidates.map(item => item.producer), ...matcher.prefix(input)]
      .map(producer => [producer.id, producer.name]));
    return { suggestions: [...unique.values()].slice(0, 5) };
  }
  const { best, confidence, margin, status } = result;
  if (status === "ambiguous" || (result.candidates.length > 1 && margin < 0.12)) {
    return { hint: "Keep typing, several producers match." };
  }
  if (!best || confidence < (session.mode === "expert" ? 0.88 : 0.82)
    || (!best.shortcut && letterCount(input) / letterCount(best.key) < 0.6)) return {};
  return { suggestions: [best.producer.name] };
}
