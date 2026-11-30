# TERROIR: intelligent search and database expansion report

Live: https://terroir-rho.vercel.app · Repository: github.com/conorghegarty-hub/terroir (main)

## 1. Files created or modified
**New:**
- `src/server/suggestions.ts`
- `src/lib/producer-name.ts`
- `src/app/api/game/[id]/suggest/route.ts`
- `src/server/__tests__/matching.test.ts`
- `src/server/data/producers/international.ts`
- `src/server/data/producers/international-2.ts`
- `src/server/data/producers/france-additions.ts`
- `src/server/data/producers/pending.ts`
- `docs/codex/task-04-matching.md`
- `docs/codex/task-05-review-fixes.md`

**Modified:**
- Matching and catalogue: `matcher.ts`, `catalog.ts`, `questions.ts`, `challenges.ts`, `rarity.ts`
- Game and API: `game.ts`, `editorial.ts`, `player-routes.ts`, `public-api.ts`, `admin-routes.ts`, `http.ts`, `store/types.ts`, `data/appellations.ts`, `lib/api-types.ts`
- UI: `components/GamePlayer.tsx`, `app/play/[mode]/PlayScreen.tsx`, `app/atlas/AtlasView.tsx`, `app/admin/page.tsx`, `app/statistics/page.tsx`, `app/how-to-play/page.tsx`, `globals.css`
- Tests: `core.test.ts`, `routes.test.ts`
- Data: `loire-alsace-champagne.ts` (Saumur added to five producers)

## 2. Search algorithm (deterministic, no AI API)
1. **Normalise.** Unicode NFD, then strip accents, lowercase, `&`→`et`, `st`→`saint`, and turn punctuation, hyphens and apostrophes into spaces.
2. **Optional words.** Strip Domaine, Château, Maison, Bodega(s), Tenuta, Weingut, Quinta, Cantina and similar. Clos, Mas, Castello and Fattoria are kept.
3. **Exact and alias index.** Every canonical name, its prefix-stripped form and each alias.
4. **Extra keys:**
   - token-set (word order ignored);
   - initials (`JF Mugnier`, `JJ Prum`);
   - particle variants (`Comte Lafon` → Domaine des Comtes Lafon).
5. **Partial names.** The input's words are a strict subset of exactly one producer's name, with at least 5 letters.
6. **Fuzzy candidates:**
   - shortlisted by a trigram index and first-word deletion keys;
   - scored by Damerau–Levenshtein distance (0, 1, 2 or 3 edits allowed, depending on length);
   - a first-word guard stops `Lafon Rochet` → Lafite;
   - given-name tolerance (`George` → Georges);
   - controlled phonetic matching (French, German and Spanish sound rules), used only when the edit distance is small.
7. **Confidence ranking.** Each candidate gets a confidence from 0 to 1, plus a margin over the second-best. A unique partial name competing with a strong whole-name typo is treated as **ambiguous**. Exact and alias hits always win.
8. **Identification and validation are separate steps.** Validation checks the producer–appellation relationships (disputed links never count). After submission, an ambiguous answer is resolved by the question if exactly one candidate fits. Otherwise the player is asked to choose.

**Speed.** Indexes are built once per catalogue version. A test with 10,000 synthetic producers keeps fuzzy queries under 5 ms.

**Suggestions:**
- The client waits 220 ms after typing, cancels stale requests and caches results per round.
- The server searches the whole catalogue, never filtered by appellation.
- Ranked modes show one correction only when all of these hold:
  - at least 5 letters;
  - the typed text covers at least 60% of the name;
  - confidence ≥ 0.82 (≥ 0.88 in Expert);
  - margin ≥ 0.12.
- An ambiguous name shows "Keep typing" with no names, and nothing appears for openings like `Arm`.
- Rate limits: 30 requests per 10 s per player, plus a per-IP cap.
- Practice learning mode: up to 5 suggestions from 3 letters, unranked.

## 3. Producers: before and after
- **Before:** 1,156, all French.
- **After:** 1,635 in the live answer bank, plus 9 in the pending-verification queue, which is excluded from play.

## 4. Producer–appellation relationships
- **Total:** 1,960 explicit relationships, plus region-level links.
- **Verified against a cited source:** **0**. All are marked *editorial*. Per-relationship verification is now supported in the admin page.

## 5. Coverage by country (producers, live)
| Country | Producers |
|---|---:|
| France | 1,226 |
| Italy | 81 |
| Spain | 68 |
| Germany | 61 |
| United States | 49 |
| Australia | 45 |
| New Zealand | 29 |
| Austria | 27 |
| Portugal | 21 |
| South Africa | 21 |
| Argentina | 13 |

These span 33 regions and 101 appellations. The Daily Challenge stays France-only; international questions appear in Practice, Expert and Regional modes.

## 6. Duplicates
- **Removed:** 0.
- **Now detected:** duplicate checking runs at load (same normalised name and commune → build error). Genuinely separate estates with the same name (Château Coutet in Barsac and in Saint-Émilion, Château Bellegrave in Pauillac and in Pomerol) are kept apart by commune.

## 7. Verification sources
No external source was fetched or checked in this pass. The new producers are editorial entries from specialist knowledge. The suggested directories (Vignerons Indépendants, Terroir Vinho, Vineland, Rare Wine Co., Sommvi, Wine Radar) were **not** accessed. The pending queue holds entries I couldn't confirm an appellation for:
- Domaine Dandelion
- Laurent Saillard
- Clos du Calvaire
- Comando G
- Anselmo Mendes
- Quinta de Adorigo
- Quinta da Costa do Pinhão
- 100 Igual
- Bodega Noemía

## 8. Test results
- **Vitest:** 86 of 86 pass. This covers all examples in the brief, plus:
  - ambiguity, wrong appellation, unrecognised answers and pending exclusion;
  - duplicate detection;
  - suggestion rules and rate limiting;
  - enumeration protection;
  - rarity smoothing and alias scoring;
  - daily freezing;
  - the 10k speed test.
- **Other checks:** TypeScript passes. ESLint shows 0 errors (9 style warnings in data files). The production build passes.
- **Browser:** tested desktop and mobile layout, Tab-to-accept, and a live check of suggestions on terroir-rho.vercel.app.
- **Codex reviews:** two rounds. All findings were fixed.

## 9. Unresolved limitations
- **Data:** nothing is source-verified yet, and the target of 2,000 *verified* producers is not met.
- **Appellation coverage:** international regions have fewer appellations than France, and some appellations have fewer than 20 producers (mostly niche and Expert ones).
- **Geography:** the Atlas map draws France only; international regions show their country name instead.
- **Accounts and multiplayer:** accounts (Supabase Auth) and real-time multiplayer are not added. Rooms use 1-second polling.
- **Rarity:** stays *estimated* until 50 real answers per question.

## 10. Deployment and migration
- **Deploys:** pushing to `main` deploys automatically on Vercel. No manual migration is needed. On first connection the database tables are created automatically (idempotent, with a lock), and the new fields live in the JSON records.
- **Settings:** the production database is Vercel's Neon (`NEON_DATABASE_URL`). `DATABASE_URL` takes priority if set.
- **Health check:** https://terroir-rho.vercel.app/api/health
