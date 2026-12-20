# Run the sandbox profile structure tests over the profile confined spawns actually use

**Complexity: 1/10** — test-only change, 0 production lines or files, 5 requirements, 4 scenarios (p=3.44)

## Goal

Every real install has `dist/serve-web/` or `src/serve-web/`, so `confinedHarnessSpawn` always builds its profile with `sandboxProfile(…, serveWebDirCount)` and does not reach the precomputed `SANDBOX_PROFILE` or `SANDBOX_PROFILE_OFFLINE`. The paren-balance, clause-shape, secret-deny-ordering, and GPU checks in `src/sandbox/index.test.ts` still look only at those two constants. A malformed or misplaced serve-web rule line could therefore pass every structural test while breaking or weakening every workspaced spawn on macOS. This change runs those checks over the built profile shape as well.

## Requirements

1. The paren-balance check covers `sandboxProfile(false, 0, 0, n)` and `sandboxProfile(true, 0, 0, n)` beside the two constants, where `n` is both `serveWebReads(janissaryRoot()).dirs.length` and a fixed `3` ("iterate over `SANDBOX_PROFILE`, `SANDBOX_PROFILE_OFFLINE`, and `sandboxProfile(false, 0, 0, n)` and `sandboxProfile(true, 0, 0, n)`").
2. The clause-shape, listing-directory, and secret-deny-ordering checks in `sandbox-profile constants` cover the same profiles.
3. The `sandbox-profile GPU access` checks cover the same profiles.
4. Each `SERVE_WEB_PACKAGE_JSON_L/R` literal clause, and each `SERVE_WEB_READ_<i>_L/R` subpath clause for `i < n`, appears exactly once, after the `$HOME` content deny and before the read secret deny ("Add an assertion that each `SERVE_WEB_READ_<i>_L/R` and `SERVE_WEB_PACKAGE_JSON_L/R` clause appears before the read secret deny").
5. No `SERVE_WEB_READ_<n>_L` clause appears in a profile built for `n` directories.

## Design decisions

- Keep the `SANDBOX_PROFILE` fast path in `confinedHarnessSpawn`. The proposal leaves the choice open. Keeping it confines the change to one test file, and the constants remain covered by the same checks, so the path is tested rather than dead and unguarded. See [Assumption 2](#assumptions).
- Collect the profiles in one module-level `HARNESS_PROFILES` list in the test file so every structural `it` iterates the same set, and keep the serve-web count beside each built profile for the new placement check.
- Deduplicate the two counts with a `Set`, so a checkout that happens to yield three directories does not test the same profile twice.
- Name the `$HOME` deny and read secret deny clause texts once as test constants, because the ordering test and the new placement test both search for them.

## Preserved behavior

1. The precomputed constants stay balanced and keep their clause shapes and deny ordering. The regression to prevent is dropping the constants from the structural checks while widening them. Pinned by `sandbox-profile constants > keeps secret denies after their carve-ins and the $HOME deny before the read carve-ins`.
2. A confined spawn's offline profile is still the built profile whenever serve-web directories exist. Pinned by `src/sandbox/harness-spawn.test.ts` `uses the offline profile variant when offline is set`.

## Assumptions

1. `src/sandbox/harness-spawn.ts:180` builds the profile with `sandboxProfile(Boolean(options.offline), skillDirs.length, executable.adapterReads.length, serveWeb.dirs.length)` whenever `serveWeb.dirs.length > 0`.
2. `src/sandbox/serve-web-reads.ts:30` `serveWebReads` lists `dist/serve-web` and `src/serve-web` "for whichever exist". A published install ships `dist/serve-web/` for `bin/serve-web`, so the fast path is unreachable in practice but still guards an install with neither.
3. `src/sandbox/serve-web-reads.ts:48` `serveWebReadRules(dirCount)` always emits the two `SERVE_WEB_PACKAGE_JSON` literal lines and two `SERVE_WEB_READ_<i>` subpath lines per directory. These lines sit inside `installReadRule`, which `src/sandbox/profile.ts:135` places directly after the `$HOME` content deny.

## Existing functionality

1. `src/sandbox/index.test.ts:40` `parenDepth`, `countOccurrences`, `subpathClause`, and `literalClause` are the helpers the new checks reuse.
2. `src/sandbox/harness-spawn.test.ts:396` already computes `serveWebReads(janissaryRoot()).dirs.length` to predict the built profile. The new list follows the same approach.

## Implementation steps

1. In `src/sandbox/index.test.ts`, import `sandboxProfile` and `serveWebReads`. Define `SERVE_WEB_PROFILES` (count and built profile for each count, online and offline) and `HARNESS_PROFILES` (the constants followed by those profiles). Point the paren-balance, clause-shape, listing, ordering, and GPU loops at `HARNESS_PROFILES`. Add the serve-web placement test. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/sandbox/index.test.ts`: the existing structural and GPU checks now cover the built profiles. A new test, `places each serve-web read once, after the $HOME deny and before the read secret deny`, covers Requirements 4 and 5 for the constants at count 0 and for each built profile.
- No live `*.sandbox.test.ts` is needed, because no profile text changes.

## Out of scope

- Removing the `SANDBOX_PROFILE` fast path, and simplifying the conditional expectations in `src/sandbox/harness-spawn.test.ts` and `src/sandbox/browser/spawn.test.ts`.
- Network-clause and Claude-temp-file checks that are specific to the constants.
- Any change to `product/specs/sandbox.md`. Neither the spec nor the `installReadRule` comment says when the precomputed profiles are used, and no behavior changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npx vitest run --project server src/sandbox`. Manually, unbalance one `SERVE_WEB_READ` rule line in `serveWebReadRules` and confirm the paren-balance and placement tests fail, then revert it.
