# test(agent-lint): pin the outside-config-directory guard in checkExactPath tests

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 5 requirements, 3 scenarios (p=3.35); the handoff waived any complexity-7 stop, and the computed rating is below it in any case.

## Goal

Pin the case-exact path check's outside-the-config-directory guard with tests, since no test currently covers a path that escapes the directory being walked. Without such a test, deleting or weakening that guard would leave every current test passing, and a later refactor of the containment check could silently start reporting found or a case hint for paths outside the config directory.

## Requirements

1. `checkExactPath` returns `{ status: 'missing' }` for the config directory's parent itself.
2. `checkExactPath` returns `{ status: 'missing' }` for an existing file in a sibling location outside the config directory, reached only by a parent segment from the config directory.
3. The sibling file created for requirement 2 is removed again whether the assertion passes or fails, so no temporary sibling file leaks.
4. `agent-lint/src/fs/exact-path.ts` is unchanged unless a new case exposes a defect in the guard, in which case the guard is fixed to the asserted missing result and the rest of the walk is kept untouched.
5. The existing inside-tree, case-mismatch, and intermediate-file cases are undisturbed.

## Design decisions

- Extend the existing temporary-tree fixture in the colocated suite with new cases, rather than adding a new test file or fixture tree, so the outside paths contrast with the inside-tree cases that share the same `configDir`.
- Assert the parent itself directly from the fixture's `configDir`, so the boundary case where the resolved path is exactly one level above the walked directory is covered.
- For the sibling case, create an existing file beside `configDir` inside the test (named from the unique temporary directory so parallel runs cannot collide), assert via a path that reaches it only through a parent segment, and remove it in a `finally` block so cleanup happens whether the assertion passes or fails.
- Leave the walk below the config directory untouched unless a new case exposes a guard defect, per requirement 4.

## Preserved behavior

1. An exact inside-tree match still returns found. Pinned by `agent-lint/src/fs/exact-path.test.ts` "finds an exact file match".
2. The config directory itself still returns found. Pinned by "finds the config directory itself".
3. A case-only mismatch still returns the full on-disk path. Pinned by "returns the full on-disk path for a case-only mismatch".
4. A path through an intermediate regular file still reports missing instead of throwing. Pinned by "reports missing instead of throwing when an intermediate segment is a regular file".

## Assumptions

1. `agent-lint/src/fs/exact-path.ts:20` "`relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)`" returns missing for a resolved path outside the config directory without walking the filesystem.
2. `agent-lint/src/fs/exact-path.test.ts:19` "`configDir = mkdtempSync(path.join(tmpdir(), 'agent-lint-exact-path-'))`" creates the walked tree directly under the system temporary directory, so its parent exists and a sibling file beside it can be created and removed.
3. `agent-lint/src/fs/exact-path.test.ts:18` "`beforeEach`" and `agent-lint/src/fs/exact-path.test.ts:25` "`afterEach`" already create and remove the inside-tree fixture, so the new sibling file only needs its own guarded cleanup inside its test.

## Existing functionality

1. `agent-lint/src/fs/exact-path.test.ts:19` "`mkdtempSync(path.join(tmpdir(), 'agent-lint-exact-path-'))`" is reused as the base from which the parent and sibling locations are derived.
2. `agent-lint/src/fs/exact-path.test.ts:1` "`import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'`" already provides the file creation and removal the sibling case needs, with no new imports required.
3. `agent-lint/src/fs/exact-path.ts:18` "`export function checkExactPath`" is the function under test, called directly with the config directory and each outside resolved path.

## Implementation steps

1. In `agent-lint/src/fs/exact-path.test.ts`, add the cases named in the Tests section: the config directory's parent itself, and an existing sibling file beside the config directory reached only by a parent segment, created inside the test and removed in a `finally` block whether the assertion passes or fails. Leave `agent-lint/src/fs/exact-path.ts` unchanged unless a new case exposes a guard defect, in which case fix only the guard to return the asserted missing result, keeping the file within the 200-line limit. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet` and `npm --prefix agent-lint run test`.
2. Extend `product/specs/agent-lint.md` with the user-visible rule that a path resolving outside the directory being checked is treated as missing, with no case hint. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet`.

## Tests

- `agent-lint/src/fs/exact-path.test.ts`: the config directory's parent itself returns missing (requirement 1).
- `agent-lint/src/fs/exact-path.test.ts`: an existing file in a sibling location beside the config directory, reached only by a parent segment, returns missing, and the sibling file is removed again whether the assertion passes or fails (requirements 2 and 3).
- Every existing test in `agent-lint/src/fs/exact-path.test.ts` keeps passing untouched, including the inside-tree, case-mismatch, and intermediate-file cases (requirement 5 and the Preserved behavior entries).

## Out of scope

- Any change to the walk below the config directory, unless a new case exposes a guard defect under requirement 4.
- The broken-relative-link rule's own reporting of outside destinations, which is covered by its own plan and tests.
- Any change under `documentation/user-documentation/` or `documentation/developer-documentation/`, any help page, the pull request title or description, and any other backlog entry.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after each step, and `npm --silent run check:diff -- --quiet` passes before publication.
2. `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test` all pass; the new outside-config-directory tests pass and no existing exact-path test changes.
3. Manual check: call `checkExactPath` with the fixture parent and with an existing sibling file reached by a parent segment, expecting missing in each case and no sibling file left behind.
