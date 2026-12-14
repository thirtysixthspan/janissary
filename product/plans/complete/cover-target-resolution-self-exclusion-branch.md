# test(agent-lint): cover the target-resolution self-exclusion branch

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 2 requirements, 3 scenarios (p=2.86)

## Goal

Make the existing `resolveTargetCandidates` self-exclusion test actually exercise the equality guard that drops a candidate resolving to the caller itself. The test currently names the caller in a temporary configuration directory without ever writing that caller file there, so the bare candidate is dropped as unresolved and the guard in `resolveTargetCandidates` is never the reason it disappears. Writing the caller fixture makes the candidate resolve as found to the caller's own path, so only the equality guard can exclude it.

## Requirements

1. In the `resolveTargetCandidates` test asserting that a candidate resolving to the caller itself is excluded and unresolved targets are skipped, in `agent-lint/src/rules/instruction-override/targets.test.ts`, the caller file exists on disk in the temporary configuration directory at the caller's relative path before the bare caller candidate is resolved.
2. The missing-target and scratch-file assertions in that same test stay unchanged and keep passing, and no production behavior changes.

## Design decisions

- Write the caller with the existing `writeText` helper at the caller's relative path (`caller.md`) in the temporary configuration directory created by the test, matching the fixture style of the neighbouring resolution cases in the same file.
- Change only that one test's fixture arrangement in `agent-lint/src/rules/instruction-override/targets.test.ts`; leave `resolveTargetCandidates` and every neighbouring assertion untouched, because the guard under test already exists and is correct.

## Preserved behavior

1. Bare candidates still resolve against the containing directory before the configuration directory. It must never regress to configuration-directory-first ordering. Pinned by `agent-lint/src/rules/instruction-override/targets.test.ts` "resolves a bare same-directory filename before the configuration directory".
2. Duplicate spellings still dedupe to the first written form. It must never report the same resolved target twice. Pinned by `agent-lint/src/rules/instruction-override/targets.test.ts` "dedupes duplicate spellings to the first written form".
3. Candidates resolving only with different letter case still do not resolve. It must never become case-insensitive. Pinned by `agent-lint/src/rules/instruction-override/targets.test.ts` "does not resolve a file differing only in case".

## Assumptions

1. `resolveTargetCandidates` excludes a found candidate whose absolute path equals the caller's own — `agent-lint/src/rules/instruction-override/targets.ts:94` "`absolutePath === file.absolutePath`".
2. The test under repair asserts self-exclusion and unresolved skipping in one case — `agent-lint/src/rules/instruction-override/targets.test.ts:140` "`it('excludes a candidate resolving to the caller itself and skips unresolved targets', () => {`".
3. `lintFile` derives the caller's absolute path by joining the configuration directory and the relative path, without writing anything to disk — `agent-lint/src/rules/instruction-override/targets.test.ts:26` "`function lintFile(configDir: string, relative: string, text = 'caller text'): LintFile {`" with `absolutePath: path.join(configDir, relative)` at line 27.
4. `writeText` writes a file under a directory at a relative path, creating parent directories — `agent-lint/src/rules/instruction-override/targets.test.ts:19` "`function writeText(dir: string, relative: string, text: string): string {`".

## Existing functionality

1. The `writeText` fixture helper in the same test file, reused to place the caller on disk — `agent-lint/src/rules/instruction-override/targets.test.ts:19`.
2. The `lintFile` helper in the same test file, which already gives the caller absolute path the fixture must match — `agent-lint/src/rules/instruction-override/targets.test.ts:26`.
3. `resolveTargetCandidates` in `agent-lint/src/rules/instruction-override/targets.ts:82`, whose equality guard at line 94 is the branch this fixture now reaches.

## Implementation steps

1. In `agent-lint/src/rules/instruction-override/targets.test.ts`, in the test at line 140, write the caller file into the temporary configuration directory at the caller's relative path with `writeText` before resolving the bare caller candidate, leaving the missing-target and scratch-file assertions unchanged. The bare candidate then resolves as found to the caller's own absolute path and only the equality guard in `resolveTargetCandidates` (`agent-lint/src/rules/instruction-override/targets.ts:94`) can drop it, so removing that guard would turn the expectation red. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `agent-lint/src/rules/instruction-override/targets.test.ts` "excludes a candidate resolving to the caller itself and skips unresolved targets": with the caller written on disk, the bare `caller.md` candidate resolves to the caller itself and is excluded (Requirement 1); the `missing/target.md` path candidate and the bare `scratch.md` candidate remain unresolved and are skipped as before (Requirement 2).
- The neighbouring resolution, case-sensitivity, deduplication, leading-slash, and environment-root cases in the same file keep passing unchanged (Preserved behavior 1–3).

## Out of scope

- Any production code change in `agent-lint/src/rules/instruction-override/targets.ts` or elsewhere; the guard already exists.
- The separate backlog entry about cleaning up temporary directories from the declared-variation tests in the same file; it remains in `product/backlog/pull-request.md`.
- Spec and help changes: this change alters no observable behavior, so `product/specs/agent-lint.md` and `help/` stay unchanged.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then run the agent-lint targets test file from `agent-lint` (after auditing `agent-lint/package-lock.json` with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json` and installing its dependencies with `npm ci --prefix agent-lint --ignore-scripts`). Concrete manual check: temporarily remove the `absolutePath === file.absolutePath` guard at `agent-lint/src/rules/instruction-override/targets.ts:94` and rerun the targets test file; expect the self-exclusion test to fail because the bare caller candidate now resolves to the caller instead of an empty result, proving the fixture reaches the guard; then restore the guard and confirm the file is green again.
