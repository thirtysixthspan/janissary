# test(agent-lint): clean up declared-variation test temporary directories

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 2 requirements, 3 scenarios (p=2.86)

## Goal

Remove the temporary directories left behind by the `declaresVariation` tests in `agent-lint/src/rules/instruction-override/targets.test.ts`. Those tests create a fresh temporary directory for every loaded target through the shared `loadedFromText` helper, but unlike the resolution and target-loading describe blocks in the same file, the `declaresVariation` block registers no cleanup hook, so every test run leaves its fixture directories in the shared system temporary directory.

## Requirements

1. After each test in the `declaresVariation` describe block in `agent-lint/src/rules/instruction-override/targets.test.ts`, every temporary directory created through the shared helper during that test is removed recursively.
2. Every existing resolution, loading, and declaration assertion in the same file stays unchanged and keeps passing, and no production behavior changes.

## Design decisions

- Add an `afterEach` cleanup inside the `declaresVariation` describe block that splices the shared `tempDirs` list and removes each directory recursively with force, mirroring the cleanup hooks already present in the `resolveTargetCandidates` and target loading describe blocks in the same file.
- Do not add environment stubbing cleanup in that block, because the `declaresVariation` tests do not stub the environment.
- Change only the test file; leave every existing resolution, loading, and declaration assertion untouched.

## Preserved behavior

1. A declaration still exempts the candidate-selection shape through the hyphen share. It must never stop exempting it. Pinned by `agent-lint/src/rules/instruction-override/targets.test.ts` "exempts the candidate-selection shape through the hyphen share".
2. A declaration inside a code span still does not exempt. It must never start exempting code-spanned declarations. Pinned by `agent-lint/src/rules/instruction-override/targets.test.ts` "does not exempt for a declaration inside a code span".
3. Duplicate spellings in resolution still dedupe to the first written form. It must never report the same resolved target twice. Pinned by `agent-lint/src/rules/instruction-override/targets.test.ts` "dedupes duplicate spellings to the first written form".

## Assumptions

1. The shared `tempDirs` list tracks every directory from `makeTempDir`, and `loadedFromText` creates its target through that helper — `agent-lint/src/rules/instruction-override/targets.test.ts:11` "`const tempDirs: string[] = [];`" with `tempDirs.push(dir)` at line 15 and `const dir = makeTempDir();` at line 35.
2. The `declaresVariation` describe block at line 202 registers no cleanup hook — `agent-lint/src/rules/instruction-override/targets.test.ts:202` "`describe('declaresVariation', () => {`" followed directly by its first `it`.
3. The `declaresVariation` tests do not stub the environment, unlike the two neighbouring describe blocks — `agent-lint/src/rules/instruction-override/targets.test.ts:151` "`vi.stubEnv('janissary', '');`" appears in `target loading` and at line 54 in `resolveTargetCandidates`, with no stub in the `declaresVariation` block.

## Existing functionality

1. The `afterEach` cleanup in the `resolveTargetCandidates` describe block, which splices `tempDirs` and removes each directory recursively with force — `agent-lint/src/rules/instruction-override/targets.test.ts:57`.
2. The identical `afterEach` cleanup in the target loading describe block — `agent-lint/src/rules/instruction-override/targets.test.ts:155`.
3. The `makeTempDir` and `loadedFromText` helpers in the same file, which are the source of the tracked directories this cleanup removes — `agent-lint/src/rules/instruction-override/targets.test.ts:13` and `agent-lint/src/rules/instruction-override/targets.test.ts:34`.

## Implementation steps

1. In `agent-lint/src/rules/instruction-override/targets.test.ts`, inside the `declaresVariation` describe block, add an `afterEach` hook that splices the shared `tempDirs` list and removes each directory with `rmSync(dir, { recursive: true, force: true })`, mirroring the hooks at lines 57 and 155 and without any environment unstubbing, leaving every existing assertion unchanged. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `agent-lint/src/rules/instruction-override/targets.test.ts` `declaresVariation` block: tests that load several targets through `loadedFromText` in one case have every tracked temporary directory removed after the test (Requirement 1); the block's existing declaration assertions keep passing unchanged (Requirement 2).
- The neighbouring resolution and target-loading cases in the same file keep passing unchanged (Preserved behavior 3).
- A `declaresVariation` test that creates no temporary directory leaves the spliced list empty and the cleanup is a no-op.

## Out of scope

- Any production code change in `agent-lint/src/rules/instruction-override/targets.ts`, `declarations.ts`, or elsewhere; the declaration logic already exists and is correct.
- Environment stubbing or unstubbing in the `declaresVariation` block; those tests stub no environment.
- Spec and help changes: this change alters no observable behavior, so `product/specs/agent-lint.md` and `help/` stay unchanged.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then run the agent-lint targets test file from `agent-lint` (after auditing `agent-lint/package-lock.json` with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json` and installing its dependencies with `npm ci --prefix agent-lint --ignore-scripts`). Concrete manual check: list the `agent-lint-instruction-override-` temporary directories before and after running only the `declaresVariation` tests; expect no new leftover directories from that run, and expect any previously stranded directories from earlier runs to be the only entries present.
