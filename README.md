# TERROIR — The Art of Knowing Wine

*Great knowledge lies beyond the famous names.*

A daily knowledge game for French wine. Each game has seven appellations, and you get twenty-five seconds for each. Name a genuine producer who makes wine under the appellation. Rarer correct answers score more, up to 700 points.

## Quick start (local demo, no accounts or database needed)

```bash
npm install
npm run dev
```

Open http://localhost:3000. Game state is saved as JSON under `.data/` (gitignored). Delete that folder to reset.

Tests:

```bash
npm test          # Vitest: data validation, matcher, rarity, challenge generation, game timing, routes
npx tsc --noEmit  # type check
npx eslint src
```

## Configuration

Copy `.env.example` to `.env.local`.

| Variable | Needed for | Notes |
|---|---|---|
| `SESSION_SECRET` | production | Signs the anonymous player cookie. Dev uses a fixed default and warns. |
| `CHALLENGE_SECRET` | production | Seeds daily challenge selection so it cannot be predicted from the source. |
| `ADMIN_PASSWORD` | admin dashboard | `/admin` is disabled when unset. |
| `DATABASE_URL` | shared persistence | PostgreSQL/Supabase connection string. Without it, the local JSON file store is used. |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | optional | Reserved for Supabase Auth accounts and Realtime rooms. See Limitations. |

In production the app refuses to start without `SESSION_SECRET` and `CHALLENGE_SECRET`.

## Database (PostgreSQL / Supabase)

1. Create a Supabase project, or any PostgreSQL 14+ database.
2. Run `db/schema.sql`, either in the Supabase SQL editor or with `psql "$DATABASE_URL" -f db/schema.sql`.
3. Set `DATABASE_URL`. In Supabase use the pooled connection string (Project Settings → Database → Connection string → "Transaction" pooler).

The producer answer bank is seeded from `src/server/data/producers/*.ts` at server start. Admin edits are stored in the database as overlays, and the seed files stay unchanged.

## Deployment

**Vercel**
1. Import the repository. Framework preset: Next.js.
2. Add `SESSION_SECRET`, `CHALLENGE_SECRET`, `ADMIN_PASSWORD` and `DATABASE_URL` (required on Vercel, because the filesystem is read-only and ephemeral).
3. Deploy.

**Any Node host or container**
```bash
npm ci && npm run build
NODE_ENV=production npm start   # port 3000
```
The file store works on a single long-running server with a persistent disk. For more than one instance, use `DATABASE_URL`.

## How it works

- `src/server/` is server-only (`import "server-only"`). It holds the producer database, answer matching, scoring and challenge generation. None of it is sent to the browser. Players can't find answers in the page source.
- `src/server/data/appellations.ts` defines 15 regions and 67 appellations. The producer files in `src/server/data/producers/` hold about 1,150 producers in a compact, line-per-producer format (see the header of `bordeaux.ts`).
- `matcher.ts` ignores accents, capitals, apostrophes and hyphens, strips prefixes such as Domaine, Château and Maison, and resolves aliases and abbreviations (such as *DRC* or *Pichon Lalande*). It forgives small typos with Damerau-Levenshtein distance, using a first-word guard so *Lafon-Rochet* never matches *Lafite*. When an answer is ambiguous it asks the player which producer they meant.
- `rarity.ts` uses estimated tiers until a question has 50 correct answers. Then it measures how often each producer is named. Each daily challenge freezes its own rarity snapshot, so every player that day is scored the same way.
- `game.ts` keeps time on the server. It allows a 3-second read period and a 25-second answer window (15 s in Expert), with 1.5 s of network grace. Early answers are rejected, late ones time out, each producer can score once per game, and the first daily attempt is the only ranked one. Suspicious patterns are flagged and kept off the leaderboard.
- `docs/ARCHITECTURE.md` is the full technical spec. `src/lib/api-types.ts` defines the contract between the API and the client.

## Features

Daily Challenge · Unlimited Practice · Regional Challenge · Expert Mode · private multiplayer rooms with share codes · answer reveal with engraved rarity badges · results page with title, rarest answer, round-by-round review and other producers · spoiler-free share text and image card · leaderboard · statistics · Wine Atlas with map, search and filters, locked during competitive play · admin dashboard (producers, verification, aliases, merges, review queue, daily overrides, rarity audit, coverage, suspicious sessions).

## Limitations — please read

1. **Producer verification.** The seed database was compiled editorially from specialist knowledge. Every entry is marked **"editorial — awaiting source verification"** and has no source URL or verification date, because none was checked when it was written. Source URLs and dates have deliberately not been invented. Use the admin dashboard to verify entries against INAO, the interprofessions (BIVB, CIVB, Comité Champagne, Inter Rhône, InterLoire…) or producers' own sites, and record the real source. Until then, treat the answer bank as well-founded but unaudited. Mistakes are possible: a missing appellation for a producer, or a since-renamed estate. Players can flag them through *Request a review*.
2. **Descriptions** are generated only from structured fields (type, commune, appellations), so they don't invent history. They are factual but plain. Richer verified facts can be added by an admin.
3. **Rarity is estimated** until real play data builds up (50 correct answers per question). The UI labels this, and no player percentages are shown before then.
4. **Accounts.** Players are anonymous, identified by a signed cookie. Supabase Auth sign-in is not wired up yet and needs Supabase credentials.
5. **Multiplayer** syncs by polling once a second. This works everywhere but is less instant than WebSockets. Supabase Realtime would need credentials and further work.
6. **Map.** The atlas map is a schematic, hand-traced outline with approximate appellation positions. It is not a survey map, and there are no appellation boundary polygons.
7. **Question pool.** 82 playable questions means the 14-day no-repeat rule cannot always hold. The generator prefers questions it hasn't used recently and falls back to the least recently used.
