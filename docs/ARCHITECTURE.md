# TERROIR — Architecture & Build Spec

This document describes how the app is built. Implementers must follow it. Product copy is in the "Copy" section at the end.

## Stack
- Next.js 16 App Router, React 19, TypeScript (strict), Tailwind CSS v4. Read `node_modules/next/dist/docs/` before using any Next API: this version has breaking changes.
- Unit tests: Vitest (`npm test`).
- Persistence uses a `Store` interface with two adapters:
  - `FileStore` (default, **local demo**): JSON files under `.data/` (gitignored), with writes serialised through one in-process queue.
  - `PostgresStore` (when `DATABASE_URL` is set): the `pg` driver against Supabase or any PostgreSQL. Schema in `db/schema.sql`.
- No external services are needed to play locally.

## Secrecy boundary
- Everything under `src/server/**` begins with `import "server-only"` (data files may skip it if they are only imported from server modules). Producer data, matching and scoring never reach the client bundle.
- Client components get questions only as `{ round, appellationName, regionName, subregion, scope, difficultyLabel, lat, lon, timeLimitSec }`. They get producers only after an answer is judged (the producer they named), and the full producer list for an appellation only on the results review screen, after the game has finished.
- Region and appellation geography (`appellations.ts`) is public and may be served to the client through an API.

## Data
### Raw producer files — `src/server/data/producers/*.ts`
Each file default-exports a string with one producer per line:
`Name | aliases (;) | commune | type | appellations (,) | tier`
- type: `D` domaine, `C` château, `M` maison/négociant, `V` cooperative, `R` récoltant-manipulant (grower), `E` other estate (clos etc.)
- appellations: ids from `appellations.ts`; `@region` means "makes wine under other AOCs of that region". A producer is eligible for a region question when any of its appellations, or an `@region` token, belongs to that region.
- tier: provisional recognition estimate, 1 to 5, mapping to Grand Public … Secret du Terroir.
- Lines starting with `//` and blank lines are ignored.
- The same official name may legitimately appear twice (for example Château Coutet in Barsac and in Saint-Émilion, or Château Bellegrave in Pauillac and in Pomerol). IDs are `slug(name)`, with `-slug(commune)` appended when a name collides.

### Catalog — `src/server/catalog.ts`
Parses the raw files into `Producer[]`:
```ts
interface Producer {
  id: string; name: string; aliases: string[]; commune: string;
  region: RegionId;            // from its first appellation
  appellations: string[];      // appellation ids; plus "@region" tokens kept separately in regionsOther
  regionsOther: RegionId[];
  type: "domaine"|"chateau"|"maison"|"cooperative"|"grower"|"estate";
  description: string;         // generated ONLY from structured fields, e.g. "Family domaine based in Cornas producing Cornas and Saint-Péray." Never invent facts.
  estimatedTier: 1|2|3|4|5;
  verification: { status: "editorial"|"verified"|"disputed"; sourceUrl: string|null; verifiedAt: string|null; note: string };
}
```
Seed entries all have `status: "editorial"`, `sourceUrl: null` and the note "Compiled from specialist knowledge; awaiting source verification." **Do not fabricate source URLs or verification dates.** Admin edits from the Store (additions, edits, merges, alias additions, verification updates) are overlaid on the seed at load time, and the catalog is rebuilt when they change.

Validation at load: every appellation id must exist, every line has 6 fields, and the tier is 1 to 5. Throw with the line number if not. A unit test asserts that every question has at least 6 eligible producers.

### Questions
A question is either a region (`region:<id>`) or an appellation (`app:<id>`), with a difficulty from 1 to 7. Region difficulties come from `REGIONS.questionDifficulty`, appellation difficulties from `APPELLATIONS.difficulty`. A question is playable only if it has ≥ 6 eligible producers (≥ 12 for difficulty ≤ 3).
Round labels: 1 The Introduction, 2 The Enthusiast, 3 The Collector, 4 The Connoisseur, 5 The Specialist, 6 The Sommelier, 7 The Master.

## Answer recognition — `src/server/matcher.ts`
1. `normalize(s)`: NFD, strip diacritics, lowercase, `&`→` et `, `st`/`ste` → `saint`/`sainte` as whole words, replace apostrophes, hyphens, dots and other punctuation with spaces, collapse whitespace.
2. Strip optional leading prefixes, repeatedly: `domaine(s)`, `dom`, `chateau`, `ch`, `maison`, `champagne`, `cave`, `caves`, `famille`, `les vignobles`, `vignobles`, `earl`, `gaec`, `scea`. Also strip a trailing `et fils`, `pere et fils`, `freres`, `et filles`, `fils` **only to make an extra key**, never as the only key. Never strip `clos`, `mas`, `le`, `la`, `les` (they carry meaning).
3. Keys per producer = normalized full name, the name with prefixes stripped, each alias likewise. Index `key → producerIds[]`.
4. Resolve `(input, questionId)`:
   - Empty input or input shorter than 3 normalized characters → `invalid`.
   - Exact key hit → candidates. If several producers share the key, prefer those eligible for the question; if more than one eligible producer remains → `ambiguous`.
   - Otherwise fuzzy: Damerau-Levenshtein on keys. Allowed distance: 0 if key length < 5, 1 if < 9, 2 if < 15, else 3. Also accept when the input's token set equals the key's token set (word order). Reject a fuzzy match where the input's first significant token differs from the key's at distance > 1. This stops "Château Lafon-Rochet" from matching "Lafite".
   - Fuzzy candidates are ranked by distance. If the best two candidates are distinct producers with equal distance → `ambiguous`, returning up to 4 candidate names (only names the input already closely matches, so nothing is revealed).
   - A matched producer not eligible for the question → `wrong_appellation`: 0 points, but the official name is shown so the player learns.
   - No match → `unrecognised`, with an option to file a review request (stored; admin can accept it, which creates or links the producer and, if the request came from a daily game, re-awards points only after admin approval and only to that submission).
5. Result also includes `matchedVia: "exact"|"alias"|"fuzzy"` for auditing.

## Scoring & rarity — `src/server/rarity.ts`
Tiers: Grand Public 10 · Amateur Éclairé 25 · Connaisseur 40 · Collectionneur 60 · Secret du Terroir 100. Max 700.
- **Estimated basis** (default): the producer's `estimatedTier`. For region questions, tier = estimatedTier (same scale).
- **Measured basis**: for a question with ≥ `MEASURED_MIN_SAMPLES` (50) correct, non-flagged answers in history, share = picks(producer)/total. Bands: ≥ 20% → GP; 8–20% → AE; 3–8% → Conn; 1–3% → Coll; < 1% (incl. never picked) → Secret.
- **Snapshot**: a `RaritySnapshot { questionId, basis, sampleSize, takenAt, shares: Record<producerId, number> }` is frozen when a daily challenge is created (from history *before* that day) and is used for every player that day. Practice, expert and regional games use the latest snapshot, recomputed at most hourly.
- The reveal shows the percentage of players only when `basis === "measured"`. Otherwise it says "Estimated rarity — not enough player answers yet". Never fabricate statistics.
- Daily snapshots also freeze each eligible producer's estimated tier. Producers absent from a frozen estimated snapshot score at tier 1. Older daily snapshots without frozen tiers use the original seed tiers where available.
- Player titles use thresholds of 0 L'Apprenti, 100 L'Amateur, 250 Le Connaisseur, 400 Le Collectionneur, 550 Le Sommelier, and 650 Maître du Terroir. Shorter games apply these thresholds to `score * 700 / (round count * 100)` without rounding.

## Challenges — `src/server/challenges.ts`
- Daily challenge number = days since 2026-12-01 (Europe/Paris) + 1. Date key in Europe/Paris.
- Deterministic generation from a seeded PRNG (seed = date key and `CHALLENGE_SECRET`), so it is unguessable from source alone. Round *n* picks a playable question with difficulty *n*, falling back to the nearest difficulty, preferring 7 distinct regions and never repeating a question used in the previous 14 days. Admin may override a day (stored).
- Modes: `daily` (7 rounds, 25 s), `practice` (random seed, 7 rounds, 25 s), `regional` (region filter: rounds use that region's appellations and the region itself, ordered by difficulty), `expert` (difficulty ≥ 5 only, 15 s), `room` (multiplayer, uses the room's seed).

## Game sessions (server-authoritative) — `src/server/game.ts`
- `GameSession { id, playerId, mode, challengeId?, roomCode?, questions[], rounds: RoundState[], createdAt, finishedAt? }` and `RoundState { servedAt, deadline, answer?, result?, points, answeredAt? }`.
- Read phase: when round *n* is served, `servedAt = now`, `openAt = servedAt + 3 s`, `deadline = openAt + limit + 1.5 s` (network grace). Answers before `openAt` are rejected. Answers after `deadline` score 0 (`timeout`). The client timer is cosmetic, and the server clock decides.
- A round accepts one final answer. `ambiguous` does not consume the round: the client must send `confirmProducerId` (one of the offered candidates) before the deadline.
- No producer may score twice in the same game (duplicate answer → 0, message "Already named this game").
- Daily: one scored attempt per player per day (by `playerId` cookie). Later attempts are allowed as unranked replays only.
- Player identity: an anonymous `playerId` UUID in a signed httpOnly cookie (HMAC with `SESSION_SECRET`), plus an optional display name. Accounts (Supabase Auth) are optional and only active with credentials.
- Anti-manipulation: rate limit answers per IP (in-memory token bucket). Flag a session as suspicious when the median response is under 2 s with ≥ 5 correct answers, when one IP has more than 5 daily completions per day, or when an answer is sent before `openAt` (rejected and counted). Flagged sessions are excluded from the leaderboard and rarity statistics until an admin clears them.
- Streak: consecutive Paris dates with a completed daily. Personal best: highest daily score.

## API (route handlers under `src/app/api/**`)
- `POST /api/game` `{mode, region?}` → `{sessionId, totalRounds, timeLimitSec, challengeNumber?}`
- `POST /api/game/[id]/round` → serves the next round: `{round, question, servedAt, openAt, deadline}`
- `POST /api/game/[id]/answer` `{round, answer, confirmProducerId?}` → `{outcome, producer?, rarity?, points, totalScore, sharePct?, basis, candidates?}`
- `GET /api/game/[id]/results` → only after finish: score, title, per-round results, rarest, rank, personal best, streak, review (other producers per question, max 40 each, sorted by name) and share text.
- `POST /api/review-request` `{sessionId, round, answer, note?}`
- `GET /api/player` → stats (best, streak, games, history). `POST /api/player` `{displayName}`
- `GET /api/leaderboard?date=` → daily ranking (non-flagged, first attempts).
- `GET /api/stats` → coverage (producers per region, by type, verification status counts), global play counts, and how many questions have a measured basis.
- `GET /api/geo` → regions and appellations (public).
- `GET /api/atlas?q=&region=&appellation=&type=` → producers. Returns **423** with `{locked:true}` if the player has an unfinished `daily` or `room` session that is less than 10 minutes old.
- Rooms: `POST /api/rooms` (create, host) → `{code}`; `POST /api/rooms/[code]/join` `{name}`; `GET /api/rooms/[code]` (poll: players, status, round, scores); `POST /api/rooms/[code]/start` (host). Every participant gets their own GameSession with the room's questions and synchronised `servedAt` per round (the room advances when everyone has answered or the deadline passes). Winner = highest total, tie-break = lower sum of response times. Polling every 1 s; Supabase Realtime is optional when configured.
- Admin `/api/admin/*`, guarded by the `ADMIN_PASSWORD` env (a session cookie after login; admin is disabled if unset): producers CRUD, verification update, alias management, merge duplicates (keep A, alias B's names into A, rewrite history), reclassify appellations, review queue (accept/reject), daily override, rarity audit (per question: basis, sample, shares), coverage, suspicious sessions (clear/confirm).

## UI
Palette: burgundy `#451C2B`, ivory `#F7F2E8`, forest `#243D32`, gold `#B39A64`, charcoal `#252525`. Fonts via `next/font/google`: Cormorant Garamond (display), Inter (UI). Paper texture with an inline SVG noise background at low opacity. Thin gold rules and hairline double borders. Engraved line illustrations as inline SVG (rolling vineyard rows, contour lines). Badges are engraved-style SVG seals per tier (concentric rings, small roman numeral I–V, tier name in small caps). No neon, no heavy gradients, no oversized rounded cards (radius ≤ 4px), no emoji, minimal icons, restrained motion (opacity/transform ≤ 200 ms; respect prefers-reduced-motion).

Pages: `/` home, `/play/[mode]` game, `/results/[sessionId]`, `/how-to-play`, `/leaderboard`, `/atlas`, `/statistics`, `/rooms` (create/join), `/rooms/[code]` (lobby + game), `/admin`.
Game screen: a top bar with "Round 4 of 7", a 7-segment progress bar, the score "125 / 700" and a circular timer (it turns burgundy in the final 5 s). Below it: the read-phase countdown (3 s), region/subregion small caps, the appellation in large serif, the instruction, scope note, a small schematic map of France with the appellation dot, a large input (autocomplete="off", no suggestions), and Submit. The reveal panel shows the verdict, the official name, the appellation, the rarity badge, the points, the share% or the "estimated" note, a fact line, a "Request review" link if unrecognised, and Next Round.
Mobile first: everything usable at 360 px width, and the input stays visible above the keyboard.

## Environment
`.env.example`: `SESSION_SECRET`, `CHALLENGE_SECRET`, `ADMIN_PASSWORD`, `DATABASE_URL` (optional), `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY` (optional, for auth and realtime). With nothing set, dev defaults are used and a console warning is printed. Production refuses to start without the secrets.

## Copy (use verbatim)
- Title: **TERROIR**. Subtitle: *The Art of Knowing Wine*. Tagline: *Great knowledge lies beyond the famous names.*
- Home explanation: "Seven appellations. Twenty-five seconds each. Find the producers nobody else thinks of."
- Home actions: Daily Challenge · Unlimited Practice · Challenge a Friend. Secondary: Regional Challenge, Expert Mode.
- Home also shows: Daily challenge No. N, personal best and current streak (when they exist).
- Nav: How to Play · Leaderboard · Wine Atlas · Statistics.
- Question instruction: "Name a producer making wine under this appellation." (For a region question: "Name a producer from this region.")
- Results title ranges as in the Scoring section. The share text must not reveal answers, e.g.
  `TERROIR No. 12 · 385/700` then one symbol per round (use "·" for 0, and "I","II","III","IV","V" for tiers), then the URL. The score denominator is the round count multiplied by 100.
- Data honesty banner (atlas, statistics, how-to-play): "Producer entries are editorially compiled and are being verified against official sources. Rarity is estimated until enough real player answers exist."

## Next 16 caching note
`next.config.ts` enables `cacheComponents`. Route segment config (`export const dynamic`, `revalidate`) is a build error. Route handlers that read cookies, headers or the request are dynamic automatically. Otherwise call `await connection()` from `next/server`. Any `new Date()` in a server component needs `connection()` first, or it should move to a client component.

## UI already built (by Claude) — API must match it
The client screens are written and call the API exactly as typed in `src/lib/api-types.ts`. That file is the contract: route handlers must return those shapes. Extra endpoints the UI uses:
- `POST /api/game/[id]/resume` → `StartGameResponse` for an existing session that belongs to the caller (rooms use this).
- `POST /api/rooms` and `POST /api/rooms/[code]/join` take `{ name? }` and return `{ code }`. `GET /api/rooms/[code]` returns `RoomState` for the caller (`isHost`, `mySessionId`).
- In a room, `POST /api/game/[id]/round` for round n+1 returns **409** `{error:"waiting"}` until every player has answered round n or round n's deadline has passed. The UI only asks once `room.round > judged` or everyone has answered, so `RoomState.round` must advance when that happens.
- `GET /api/leaderboard?date=YYYY-MM-DD` → `LeaderboardResponse` (top 100). `GET /api/stats` → `StatsResponse`. `GET/POST /api/player` → `PlayerResponse`.
- `GET /api/atlas` returns at most 200 producers plus `total`.
- `shareText` format: `TERROIR No. 12 · 385/700\n<one token per round, separated by spaces: "·" for 0 points, else I/II/III/IV/V>\n<origin>/`. The round count sets the denominator.
Shared client helpers: `src/lib/tiers.ts` (tier names, titles, Paris date key, challenge number). Server code may import it.
