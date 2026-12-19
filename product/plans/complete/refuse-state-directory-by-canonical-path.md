# Refuse the `.janissary` state directory and project root by canonical path so a differently cased name cannot bypass the exclusion

**Complexity: 2/10** — ~3 changed production lines in 1 file, 4 requirements, 2 test scenarios (p=3.72)

## Goal

From a shell with no workspace, `serve web` refuses the project root and its `.janissary` state directory, but on a case-insensitive filesystem such as macOS's default APFS volume `serve web .JANISSARY` or `serve web .Janissary/workspace/other` passes every check. The local real-path check resolves with Node's `realpathSync`, which keeps the case the user typed, so the comparison against the literal `<root>/.janissary` misses and the server publishes transcripts, recordings and other agents' clones on every network interface. Compare canonical on-disk paths instead, so the state directory and the root are refused whatever case is typed.

## Requirements

1. From a shell with no workspace on a case-insensitive filesystem, `serve web .JANISSARY` is refused with `Cannot serve .JANISSARY: not a directory inside <root>.` and opens no tab ("refuse the .janissary state directory … by canonical path so a differently cased name cannot bypass the exclusion").
2. From a shell with no workspace on a case-insensitive filesystem, `serve web .Janissary/workspace/alpha` is refused with the same line naming what was typed and opens no tab ("`serve web .Janissary/workspace/other` from the launch shell passes every check").
3. The refusal rows for a differently cased spelling run only where the test's temporary directory is case-insensitive, and are skipped on a case-sensitive filesystem, where such a path names no existing directory ("guarded so they run only where the temporary directory is case-insensitive").
4. `product/specs/serve-web.md` § Where a server may serve from says the real-location check compares canonical names, so the root and state directory are refused whatever letter case the path is typed in.

## Design decisions

- `realAllowed` in `src/plugins/serve/check-path.ts` resolves both the area and the candidate with `realpathSync.native` instead of `realpathSync`, so `isInsideRoot` and `excludedFromRoot` both see the on-disk case (Assumption 1, Assumption 2).
- The written-path check in `resolveServedDirectory` stays as it is: it can only add refusals, never accept a path, so a case mismatch there is harmless once the real-path check is canonical (Proposal).
- The returned served directory is still the resolved typed path, since python serves the same directory by either spelling, and the metadata row keeps showing what was typed below the area (existing behavior).
- The comment above `resolveServedDirectory` says the real-path comparison uses canonical case, since that is the property the exclusion now depends on.
- The case-insensitivity guard in the test probes an upper-cased spelling of the `.janissary` directory the `beforeEach` creates, and uses `it.runIf` so the rows are reported as skipped rather than silently passing on Linux (Assumption 3).

## Preserved behavior

1. The lowercase refusals stay: `web`, `web .janissary`, `web .janissary/workspace/alpha`, and the `docs/root-link` and `docs/state-link` symlinks from a no-workspace origin are refused naming the root; pinned by `serve web refusals` › `refuses %s, the project root or its state directory, for an origin with no workspace clone` in `src/plugins/serve/activate.test.ts`. A regression would let the canonical resolution miss a path the literal resolution caught.
2. A no-workspace origin still serves a subdirectory such as `docs`; pinned by `serve web launches` › `starts unconfined inside the project root for an origin with no workspace clone`. A regression would refuse every path because the area's canonical path no longer contains the candidate's.
3. A workspace clone under `.janissary/workspace/` is still served from its own shell; pinned by `serves the origin's cwd for a bare serve web, and passes --port through as the known port`.
4. A symbolic link inside the clone that leads outside it is still refused; pinned by the `escape` row of `refuses %s with the one path refusal, naming the workspace`.

## Assumptions

1. `src/plugins/serve/check-path.ts:32` — `const dir = realpathSync(area.dir);` and the next line `const real = realpathSync(candidate);` are the only real-path resolutions in the serve path check.
2. On this repository's macOS host, `realpathSync('<tmp>/.JANISSARY')` returns `<tmp>/.JANISSARY` while `realpathSync.native('<tmp>/.Janissary/workspace/alpha')` returns `<tmp>/.janissary/workspace/alpha`, and `realpathSync.native` of the test's already-`realpathSync`ed `mkdtempSync` root returns it unchanged (checked with `node -e` before planning).
3. `src/plugins/serve/activate.test.ts:76` — `clone = path.join(root, '.janissary', 'workspace', 'alpha');` creates `.janissary` under the temporary root in `beforeEach`.

## Existing functionality

1. `src/plugins/serve/check-path.ts:24` — `excludedFromRoot(root, directory, join)` already decides the root and state-directory exclusion; it is reused unchanged.
2. `src/plugins/files.ts:18` — `isInsideRoot(root, candidate)` does the containment comparison on whatever paths it is given.
3. `src/plugins/serve/activate.test.ts:121` — the `it.each` refusal table for a no-workspace origin is the pattern the new guarded rows follow.

## Implementation steps

1. In `src/plugins/serve/check-path.ts`, switch both resolutions in `realAllowed` to `realpathSync.native` and update the comment above `resolveServedDirectory` to say the real-path comparison uses canonical, on-disk case. `serve web .JANISSARY` from the launch shell on macOS then answers `Cannot serve .JANISSARY: not a directory inside /repo.` Build: `$janissary/scripts/run.mjs check-diff`.
2. In `src/plugins/serve/activate.test.ts`, add a case-insensitivity probe and a guarded `it.each` with rows for `web .JANISSARY` and `web .Janissary/workspace/alpha`. Build: `$janissary/scripts/run.mjs check-diff`.
3. Update the real-location sentence in `product/specs/serve-web.md` § Where a server may serve from.

## Tests

In `src/plugins/serve/activate.test.ts`, `serve web refusals`, run only where the temporary directory is case-insensitive:

- `web .JANISSARY` from a no-workspace origin at the root is refused naming the root and opens no tab (Requirement 1, Requirement 3).
- `web .Janissary/workspace/alpha` from the same origin is refused the same way (Requirement 2, Requirement 3).

## Out of scope

- Excluding other root contents such as `.git` or `.env`, which the spec already states are exposed.
- Symbolic links created inside a served directory after the server starts, which plain `http.server` follows as the spec states.
- Remote origins, whose paths are only checked as written on the far side's filesystem.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manually, on macOS in the `janus` launch shell at the project root, run `serve web .JANISSARY` and `serve web .Janissary/workspace`: each answers `Cannot serve …: not a directory inside <root>.` and opens no tab, while `serve web docs` still opens a server tab. A server tab opening for either cased spelling shows the fix is missing.
