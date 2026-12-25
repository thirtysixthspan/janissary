# Cover the valid demos repository character and length boundaries

**Complexity: 2/10** — test-only change with 0 production lines or files, driven by 6 requirements and 6 scenarios (p=3.67)

## Goal

The valid decode-path tests for the hand-edited `demos.repository` setting never exercise a dot or underscore in the owner, a hyphen or uppercase letter in the repository name, or a one-character owner or name, even though each side of `repositoryValue` accepts letters, digits, `.`, `_` and `-` with a one-character minimum. If the name side lost `-` from its character class, or either segment minimum rose above one character, every existing test would stay green while `loadConfig` silently left `demos` absent for repositories such as `owner/my-repo` or `a/b`. This fix adds decode-path test cases for each missing boundary so a narrowing of either character class or either minimum fails a test that names the value it rejected.

## Requirements

1. A repository with a dot in the owner (for example `own.er/name`) is read through `loadConfig` as `demos: { repository: 'own.er/name' }`.
2. A repository with an underscore in the owner (for example `own_er/name`) is read through `loadConfig` as `demos: { repository: 'own_er/name' }`.
3. A repository with a hyphen in the name (for example `owner/my-repo`) is read through `loadConfig` as `demos: { repository: 'owner/my-repo' }`.
4. A repository with an uppercase letter in the name (for example `owner/Name`) is read through `loadConfig` as `demos: { repository: 'owner/Name' }`.
5. A repository with a one-character owner (for example `a/name`) is read through `loadConfig` as `demos: { repository: 'a/name' }`.
6. A repository with a one-character name (for example `owner/b`) is read through `loadConfig` as `demos: { repository: 'owner/b' }`.

## Design decisions

- This is a test-only change: no production code changes, because `repositoryValue` already implements the promised character classes and minima and the application-config spec already states them; only the tests proving them are missing.
- The new cases go through the decode path in `src/config.test.ts` (write `.janissary/config.json`, then assert on `loadConfig(tmpDir).demos`), because that is the path `repositoryValue` guards; cases in `src/sandbox/environment.test.ts` assign `getConfig().demos` directly and never decode, so they cannot pin these boundaries.
- Each new value isolates exactly one missing character or boundary against an otherwise plain `owner/name` shape, so removing that character from that side's class, or raising that side's minimum above one, fails only the case that proves it.
- The six values are added as one parametrized table beside the existing valid demos tests, following the malformed-repository table already in the same file, with the expected value asserted exactly with `toEqual` on `loadConfig(tmpDir).demos`.

## Preserved behavior

1. A mixed valid repository mixing an uppercase hyphenated owner with an underscored dotted name must still be read exactly, guarding against a change that breaks the already-covered characters while extending the table; the representative existing test is "reads a valid demos repository" in `src/config.test.ts`.
2. A malformed repository must still leave `demos` absent while a neighboring valid setting is still read, guarding against the new valid cases loosening rejection of empty sides or invalid characters; the representative existing test is "leaves demos absent for the malformed repository %p while reading a neighbour" in `src/config.test.ts`.
3. `demos` must still be absent from a fresh config and from a backfilled older config, guarding against the new cases writing the setting by default; the representative existing tests are "does not write demos into a fresh config" and "does not add demos when backfilling an older config" in `src/config.test.ts`.

## Assumptions

1. `src/config-decode.ts:44` — `repositoryValue` accepts only `/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/`, so each side has its own character class containing letters, digits, `.`, `_` and `-`, and each `+` sets a one-character minimum per side.
2. `src/config.test.ts:620` — the only existing mixed valid decode case is `'Owner-1/name_2.x'` in "reads a valid demos repository", which puts a hyphen, uppercase and a digit in the owner and an underscore, a dot and a digit in the name, leaving the six cases in Requirements unexercised; the other valid decode cases use plain `'owner/name'`.
3. `src/sandbox/environment.test.ts:155` — `getConfig().demos = { repository: 'Owner/Name' }` and the `'owner/name'` assignment at line 166 bypass `repositoryValue`, so they cover none of the missing decode boundaries.
4. `product/specs/application-config.md:26` — the spec already promises that each part is "non-empty and made only of letters, digits, `.`, `_` or `-`", so no spec change is needed for these cases; the tests bring coverage up to the stated behavior.

## Existing functionality

1. `src/config.test.ts:628` — `expect(loadConfig(tmpDir).demos).toEqual({ repository: 'Owner-1/name_2.x' })` is the decode-path assertion shape the new cases reuse: write the config file under the per-test temporary directory, load it, and assert the exact `demos` value.
2. `src/config.test.ts:671` — the malformed-repository `it.each` table is the parametrized pattern to follow for the valid side: one row per value, the value shown in the test name, and fresh per-test setup from the surrounding `beforeEach`.
3. `src/config-decode.ts:42` — `function repositoryValue(value: unknown)` is the existing validator the new cases exercise unchanged; nothing about it is extended or replaced.

## Implementation steps

Add one parametrized valid-repository table to `src/config.test.ts` directly beside "reads a valid demos repository", with the six values from Requirements (`own.er/name`, `own_er/name`, `owner/my-repo`, `owner/Name`, `a/name`, `owner/b`); each row writes `{ demos: { repository } }` to the temporary `.janissary/config.json` and asserts `loadConfig(tmpDir).demos` equals `{ repository }` exactly. After this step, run the build command `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` for this task) and fix any failure before proceeding. No other file changes in this step.

## Tests

In `src/config.test.ts`, the new parametrized cases cover Requirements 1–6 respectively: dot in owner, underscore in owner, hyphen in name, uppercase in name, one-character owner, and one-character name, each through the real `loadConfig` decode path with an exact `toEqual` assertion on `loadConfig(tmpDir).demos` (Requirements 1–6; test standards *Covers boundaries* and *Each case adds something*, because each value isolates one character class or minimum the existing cases miss). The existing tests named under Preserved behavior must keep passing unchanged.

## Out of scope

- Any change to `repositoryValue` or the accepted character classes: the regex already matches the spec, and the entry reports missing coverage, not wrong behavior.
- Cases in `src/sandbox/environment.test.ts`: direct `getConfig().demos` assignment bypasses decoding, so adding the missing characters there would not pin the boundaries this entry is about.
- The confined-browser `JANISSARY_DEMOS_REPOSITORY` backlog entry that follows this one in `product/backlog/pull-request.md`: it is a separate entry and is left untouched.
- Help and user or developer documentation: no command, flag, or key binding changes, and the application-config spec already describes this behavior.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (as `npm --silent run check:diff -- --quiet`) and confirm the diff-scoped lint, typecheck, and tests for `src/config.test.ts` pass. Then confirm fault detection concretely: each new value matches the current `/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/` in `src/config-decode.ts:44` only because of the character or length it isolates, so removing `.` or `_` from the owner class, `-` or uppercase letters from the name class, or raising either `+` minimum above one in that regex makes the corresponding new case fail while the plain `owner/name` cases still pass; a visible failure is a green run after such a one-character regex narrowing, which shows the case does not pin its boundary.
