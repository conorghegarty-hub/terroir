# Codex task 4 — intelligent producer matching, protected autocomplete, data model

Work in this repository (Next.js 16 App Router + TS + Tailwind v4). `cacheComponents` is ON: never use `export const dynamic` or `revalidate`. Read docs/ARCHITECTURE.md and AGENTS.md first.

Rules:
- Do NOT run npm install. Everything needed is installed. Do not add Fuse.js or other libraries: implement what you need.
- Vitest may not start in your sandbox. Claude will run it. You must still run `npx tsc --noEmit` and `npx eslint src`.
- Do not commit.
- Do NOT edit files under src/server/data/producers/. Claude owns the data. You may change the parsing code in catalog.ts.

## Context
Claude has added international regions to src/server/data/appellations.ts (Region has optional `country`, default "France") and international appellations. It has also added src/server/data/producers/international.ts, which is registered in catalog.ts. The atlas map (FranceMap) only draws France.

## A. Countries
- Derive producer.country and subregion from the data.
- Daily Challenge stays France-only: add the constant DAILY_COUNTRIES = ["France"] in challenges.ts.
- Practice and Expert include all countries.
- The Regional Challenge picker (src/app/play/[mode]/PlayScreen.tsx) groups regions by country.
- In the game and atlas UIs, show the France map only for French questions and regions. Otherwise show the country name in small caps.
- /api/geo returns the country per region. The atlas gets a country filter. Statistics byRegion includes country.

## B. Matcher service (src/server/matcher.ts)
Keep the existing exports compatible. Every mode uses this service.

Matching additions:
- **Phonetic key.** A careful French/German/Spanish-aware simplification: ph→f, qu→k, c before a/o/u→k, ü/ue→u, ö/oe→o, ä/ae→a, double letters→single, y→i, drop non-initial h, strip silent final letters. Use it only as a secondary signal, and only when edit distance ≤ max(2, 25% of length).
- **Token-set matching.** Accept reordered words.
- **Optional words.** Extend prefix stripping with bodega(s), tenuta, weingut, quinta, cantina and azienda agricola. Do not strip castello or fattoria.
- **Initials and abbreviations.** Generate an initials key from multi-token given names: Jacques-Frédéric Mugnier → "jf mugnier", Joh. Jos. Prüm → "jj prum". Explicit aliases still apply.
- **Given-name tolerance.** "George Roumier" → Georges Roumier, using edit distance on the given-name token.
- **Particles.** "Comte Lafon" → Domaine des Comtes Lafon: allow singular/plural, and strip the particles des, de, du, la and le, but only to make extra matching keys, never as the only key.
- **Partial names.** If the input's tokens are a strict subset of exactly ONE producer's significant tokens, and the input has ≥ 5 normalized letters, match with confidence "partial". If more than one producer contains those tokens, return ambiguous. "Lafon" → ambiguous, because it matches both Comtes Lafon and Lafon-Rochet. An exact alias such as Jaboulet still resolves.

Output and safeguards:
- Return a confidence score from 0 to 1 for each candidate, as `{status, best, candidates, confidence, margin}`.
- Keep the first-token guard, so "Lafon Rochet" never resolves to Lafite.
- Keep identification and appellation validation as separate functions: `identify(input)`, then `validate(producerId, questionId)`.
- Pending-verification producers (see D) are never returned.

Performance: precompute indexes once per catalog version (a key map, plus a trigram index for candidate retrieval). Fuzzy search must stay under 5 ms for 10,000 producers. Add a perf test that generates 10,000 synthetic producers.

Required tests (all must pass):

| Input | Expected result |
|---|---|
| DRC | Domaine de la Romanée-Conti |
| Armand Rouseau | Domaine Armand Rousseau |
| Chateau Margaux | Château Margaux |
| George Roumier | Domaine Georges Roumier |
| JF Mugnier | Domaine Jacques-Frédéric Mugnier |
| Coche Dury | Domaine Coche-Dury |
| JJ Prum | Joh. Jos. Prüm |
| Comte Lafon | Domaine des Comtes Lafon |
| Lopez Heredia | R. López de Heredia Viña Tondonia |
| Rousseau Armand (reversed) | Domaine Armand Rousseau |
| Lafon | ambiguous |
| Lafon Rochet | never Lafite |
| Gaja | Gaja |
| Vega Sicilia | Vega Sicilia |
| Egon Muller | Egon Müller |
| zzqx | unrecognised |

All existing matcher tests must keep passing.

## C. Suggest endpoint and autocomplete UI, with competitive integrity

### Endpoint
`POST /api/game/[id]/suggest {round, input}`
- Owner only, and only for the currently open round.
- Rate limit: 30 requests per 10 s per player, with a looser per-IP limit. Return 429 when exceeded.
- Search the WHOLE catalog. Never filter by the current appellation, and never reveal eligibility.

### Ranked and strict modes (daily, room, regional, expert)
- Return at most ONE suggestion, and only when all of these hold:
  - the normalized input has ≥ 5 letters;
  - the input is already close to the target: input length / key length ≥ 0.6, or the input is an exact alias or abbreviation hit such as DRC or JJ Prum;
  - confidence ≥ 0.82 (≥ 0.88 in expert);
  - the margin over the second distinct producer is ≥ 0.12.
- If ambiguous, return `{hint: "Keep typing, several producers match."}` with no names.
- Never prefix-complete: input "Arm" must return nothing.

### Practice with assisted mode ON
- Up to 5 suggestions, prefix plus fuzzy, from ≥ 3 letters, still searching the whole catalog.
- Assisted mode is a toggle on the practice intro screen labelled "Learning mode: suggestions shown, results unranked". Store it on the session.
- Show a small "Learning mode" label in the game top bar.

### Client (src/components/GamePlayer.tsx)
**Style.** Keep TERROIR's look: an ivory panel, a hairline gold border, Cormorant for names, an Inter small-caps label, radius ≤ 3px, and a 150 ms opacity/translate transition that respects reduced motion.

**Requests.**
- Debounce 220 ms and abort stale requests.
- Keep a client-side LRU cache of input → result per round.
- Send no request when the input has fewer than 5 letters (3 in assisted mode).

**Panel.** It sits directly beneath the input, with the label "Did you mean?" and then the suggestion(s).

**Keyboard and pointer:**
- Click or tap accepts a suggestion.
- Tab accepts the highlighted suggestion.
- ArrowUp/ArrowDown move the highlight.
- Enter submits what is in the input. If a suggestion is highlighted via the arrows, Enter accepts it into the input instead, and does NOT submit.
- Escape closes the panel.
- Accepting only fills the input. It never submits.

**Layout and accessibility.** The panel must not cover the Submit button: render it in-flow on mobile, pushing the button down. Use ARIA combobox/listbox/option with aria-activedescendant. Never block typing. Suggestions disappear when the round ends.

## D. Data model
**Raw line format:**
- Optional 7th column `pending` marks the pending-verification queue. Pending producers are excluded from the matcher, questions and atlas, and shown in an admin "Pending verification" list. For pending rows the appellation column may be `?` (unknown); skip appellation validation for those rows.
- Optional 8th column holds the official website URL (may be empty).

**Producer fields.** Add country, subregion (from the first appellation), normalizedName, officialWebsite, and
`relationships: {appellationId, status: "editorial"|"verified"|"disputed", sourceUrls: string[], verifiedAt: string|null}[]`.
- Seed relationships are editorial, with no sources.
- The admin can set a relationship's status and sources through a new overlay kind, "relationship".
- A producer is verified only when all of its relationships are verified.

**Scoring.** Validation uses the relationship list: editorial and verified relationships both count, disputed ones do not.

**Duplicates.** Detect them at load: the same normalized name and the same commune → throw, citing both line numbers (add a test). Report the duplicate count in admin coverage.

## E. Rarity smoothing
The measured basis uses Bayesian smoothing: smoothedShare = (picks + α·prior) / (N + α), with α = 20. The prior is the estimated tier's midpoint share: tier 1 = 0.25, tier 2 = 0.12, tier 3 = 0.05, tier 4 = 0.02, tier 5 = 0.005.

Switch to the measured basis when N ≥ 50, as before, and keep freezing it in the daily snapshot as already done.

Aliases must score identically, since scoring is keyed by producer id. Add a test that "DRC" and "Domaine de la Romanée-Conti" get the same points.

## F. Review requests
**Stored fields:** answer, questionId, questionName, createdAt, suggestedMatches (the top 3 names from identify), status, and playerEvidence (optional text ≤ 500 chars plus an optional URL).

**Player side.** "Request a review" on the reveal opens a small inline form for optional evidence.

**Admin review queue.** Show these requests. The admin can:
- approve the answer as an alias of an existing producer;
- create a producer (pending or editorial);
- add a relationship;
- reject.

Never auto-award points.

## G. Tests (Vitest)
- **Suggestion rules:**
  - short input gets nothing;
  - "Arm" gets nothing in ranked modes;
  - "Armand Rouseau" gets a suggestion in ranked modes;
  - an ambiguous input returns the hint without names;
  - assisted mode returns at most 5;
  - the rate limit returns 429;
  - suggest never reveals eligibility: the same input gives the same output regardless of the question.
- Enumeration protection.
- Pending rows are excluded.
- Duplicate detection.
- Smoothing math.
- Equal scoring across aliases.
- 10k performance.

Keep all existing behaviour working.

## Report
Report the files changed, a summary of the algorithm, and anything left undone.
