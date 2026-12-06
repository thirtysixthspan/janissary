# Repoint stale file-target anchors in the pull request description

**Complexity: 1/10** — four anchor corrections in the live PR body, no production files or tests (p=2.71).

## Goal

The open PR's description cites line anchors for four file-target claims that were moved by the missing-root repair: the in-root symlink case and the canonical recheck block now point at the missing-root test and the early-return guard, and the empty-workspace/project-root and just-over-ceiling cases now point at unrelated tests. The goal is to repoint only those four anchors at the code and tests that prove the existing sentences, so a reviewer can follow each claim to the right place without changing what the PR says it does.

## Requirements

1. The in-root symlink sentence cites the current canonical-target block in `src/mcp/file-target.ts` and the current in-root symlink case in `src/mcp/file-target.test.ts`.
2. The empty-workspace and project-root resolution sentence cites the current `harnessFileRoot` cases and the empty-workspace containment case in `src/mcp/file-target.test.ts`.
3. The just-over-ceiling sentence cites the current size-refusal case in `src/mcp/file-target.test.ts`.
4. Every other sentence, anchor, code file, test, spec, help page, pending plan, and the PR title remain byte-for-byte unchanged.
5. The revised body is applied to the still-open PR through `gh pr edit --body-file ./temp/pr-body.md` after the branch change is pushed.

## Design decisions

- Treat the recorded `Proposal` as a starting point and confirm each replacement against the checked-out PR head and the live body before editing.
- Keep each cited anchor in its original position inside its sentence and change only the `path:line` token, so no prose is rewritten.
- Use the line ranges of the named tests and blocks as they exist at the PR head; do not renumber or reformat source to match the description.
- Apply the description edit only after the push, because the body is a live GitHub artifact and the file edits must be on the branch first.
- Avoid change-set statistics in the corrected paragraphs, as the task directs.

## Preserved behavior

1. `resolveFileTarget` still canonicalizes the resolved target and rechecks containment and protected names before stat and read; `src/mcp/file-target.test.ts:151` (`resolves an in-root symlink to its canonical target and reads that path`) must keep passing.
2. `harnessFileRoot` still falls back to the project root for an absent or empty workspace; `src/mcp/file-target.test.ts:57` (`falls back to the project root for an empty workspaceDir`) must keep passing.
3. `classifyTextFile` still refuses a file one byte over `EDITOR_MAX_BYTES` before reading the body; `src/mcp/file-target.test.ts:101` (`refuses one byte over 16 MiB before reading the body`) must keep passing.
4. The MCP open and edit tools, their registry, guards, remote relay, editor save and rename paths, and web tab are unaffected by this description-only repair; `src/mcp/executor.test.ts:403` (`returns the editor size refusal for an oversized target without opening a tab`) must keep passing.

## Assumptions

- `src/mcp/file-target.ts:88-91` is the canonical recheck block: `const canonicalRefusal = checkRealTarget(realRoot, realTarget) ?? checkProtectedPath(...)`.
- `src/mcp/file-target.test.ts:150-163` is the in-root symlink case, headed by `resolves an in-root symlink to its canonical target and reads that path`.
- `src/mcp/file-target.test.ts:53-59` holds the `harnessFileRoot` fallback cases for no clone and an empty `workspaceDir`, and `src/mcp/file-target.test.ts:79-90` is the empty-workspace containment case.
- `src/mcp/file-target.test.ts:101-108` is the synchronous just-over-ceiling refusal case ending in `expect(reads).toEqual([])`.
- `src/mcp/file-target.ts:81` is the missing-root early-return guard and `src/mcp/file-target.test.ts:139-148` is the missing-root test, so the old anchors are stale.

## Existing functionality

1. The live PR body is the artifact to correct; read it with `gh pr view <reference> --json body` and write the full revised text to `./temp/pr-body.md`.
2. `gh pr edit <reference> --body-file ./temp/pr-body.md` is the existing publication path named by the task; the body file ends in a single trailing newline so the stored body keeps its original tail.
3. The existing plan-promotion and backlog-removal mechanics in `ai/tasks/feature/work-pull-request-issue.md` give this description-only fix a change to ship: the plan file moves to `product/plans/complete/` and the recorded backlog entry is removed.

## Implementation steps

1. Confirm the PR is open and on its recorded head, read the live body and the four anchors' current targets in the checked-out files, and record the replacement line ranges. Check with `npm --silent run check:diff -- --quiet` (the diff-scoped `$janissary/scripts/run.mjs check-diff` loop).
2. Write the fix plan under `product/plans/draft/`, rate it, and move it to `product/plans/ready/`. Check with `npm --silent run check:diff -- --quiet` (the diff-scoped `$janissary/scripts/run.mjs check-diff` loop).
3. Promote the plan to `product/plans/complete/` and remove only the resolved backlog entry from `product/backlog/pull-request.md`, leaving the other two entries byte-for-byte unchanged. Check with `npm --silent run check:diff -- --quiet` (the diff-scoped `$janissary/scripts/run.mjs check-diff` loop).
4. Commit and push those repository changes to the existing head branch, then build `./temp/pr-body.md` from the live body with only the four anchor tokens replaced and apply it with `gh pr edit --body-file ./temp/pr-body.md`; read the body back to confirm. Check with `npm --silent run check:diff -- --quiet` (the diff-scoped `$janissary/scripts/run.mjs check-diff` loop).

Observable result: step 16's symlink line reads `src/mcp/file-target.test.ts:150-163` and `src/mcp/file-target.ts:88-91`, step 18's line reads `src/mcp/file-target.test.ts:53-59` and `src/mcp/file-target.test.ts:79-90`, and step 17's line ends with `src/mcp/file-target.test.ts:101-108`.

## Tests

No new automated tests: this is a documentation-only repair to the PR body, with no application behavior changed. Verify by reading each new anchor at the PR head as the testing practices prescribe for documentation-only plans. No files under `ai/` receive automated coverage.

## Out of scope

No source, test, spec, help page, user or developer documentation, pending plan, PR title, or other description paragraph changes. No refiling to `product/backlog/documentation.md` is needed: the resolved entry does not ask for a documentation-tree change. The other two backlog entries stay as they are, and the PR stays open and unmerged.

## Verification

Run `npm --silent run check:diff -- --quiet` (the `$janissary/scripts/run.mjs check-diff` loop) after each change. Then read `src/mcp/file-target.ts:88-91`, `src/mcp/file-target.test.ts:53-59`, `79-90`, `101-108`, and `150-163` at HEAD and confirm the named test or code path proves the sentence that cites it; read the live body again and confirm no other anchor changed. An incomplete edit would leave the missing-root test at an in-root symlink anchor or the early-return guard at the canonical recheck anchor.
