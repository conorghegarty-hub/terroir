# Codex task 5 — fix review findings

Same rules as task-04:
- No npm install.
- No `export const dynamic`.
- Do not edit src/server/data/producers/.
- Do not commit.
- Run `npx tsc --noEmit` and `npx eslint src`. Claude runs Vitest.

Fix all four findings. Add a regression test for each.

1. **Keep prefix suppression out of answer judging (src/server/matcher.ts ~208).** The shared matcher must accept prefix-like typos when judging a submitted answer. For example, `Cheval Blan` must resolve to Château Cheval Blanc, as the old matcher did. Prefix suppression belongs only in the ranked suggestion path (src/server/suggestions.ts), where "Arm" must still return nothing.

2. **Preserve relationship evidence on general admin edits (src/server/catalog.ts ~164).** A general producer edit (name, aliases, commune, type, tier, website) must keep the existing relationship records untouched. Producer-level status must not rebuild or overwrite them. Change relationship status and evidence only through the relationship overlay action. If the admin form still sends a producer-level verification status, ignore it for relationships. Derive the producer-level status from the relationships. Update the admin UI so verification is edited per relationship.

3. **Resolve unique partial names before fuzzy matching (src/server/matcher.ts ~174).** When the input's tokens are a strict subset of exactly one producer's significant tokens, and the input has at least 5 letters, return that producer as `partial` and do not let a fuzzy hit replace it. An exact or alias hit still takes precedence over a partial one.

4. **Stop presenting disputed links as confirmed (src/server/public-api.ts ~142 and the reveal).** Public outputs must exclude appellations whose relationship is disputed:
   - Atlas filters and lists;
   - the reveal's appellationNames;
   - the results review lists;
   - the generated description.

   The admin view still shows them, labelled "disputed".
