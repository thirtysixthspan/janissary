# Repoint stale confirmation and relay anchors in the pull request description

**Complexity: 1/10** — eight anchor tokens in the live PR body, no production files or tests (p=2.84).

## Goal

The open PR's description cites line anchors for the confirmation, Unauthorized, and remote-relay claims that drifted after the recent repairs: the two confirmation anchors now land on a callback close and a refusal branch, the Unauthorized anchor lands on a closing line, and the three relay anchors land on question-replay and batch-option assertions. The goal is to repoint only those tokens at the code and tests that prove the existing sentences, so a reviewer can follow each claim to the right place without changing what the PR says it does.

## Requirements

1. The confirmation anchors cite the current remote and local success returns in `src/mcp/file-executor.ts`.
2. The Unauthorized anchor cites the current identity guard in `src/mcp/file-executor.ts` in both the behavior-example transcript and How-to-verify step 11.
3. The relay anchors cite the current file-tool relay tests in `src/remote/mcp-relay.test.ts` in both the behavior-example transcript and How-to-verify step 10.
4. Every other sentence, anchor, code file, test, spec, help page, pending plan, and the PR title remain byte-for-byte unchanged.
5. The revised body is applied to the still-open PR through `gh pr edit --body-file ./temp/pr-body.md` after the bookkeeping change is pushed.

## Design decisions

- Treat the recorded `Proposal` as a starting point and confirm each replacement against the checked-out PR head and the live body before editing, including rejecting line numbers that do not exist at this head.
- Keep each cited anchor in its original position inside its sentence and change only the `path:line` token, so no prose is rewritten.
- Use the exact line of the named success return, guard, or test declaration as it exists at the PR head; do not renumber or reformat source to match the description.
- Leave the four file-target anchors repointed by the earlier repair untouched; they already resolve.
- Apply the description edit only after the push, because the body is a live GitHub artifact and the repository changes must be on the branch first.
- Avoid change-set statistics in the corrected paragraphs, as the task directs.
- End the body file in a single trailing newline so the stored body keeps its original tail.

## Preserved behavior

1. `createFileExecutor` still returns the exact `Opened <name> in Janissary.` confirmation for both the remote and local success paths; `src/mcp/executor.test.ts:343` must keep passing.
2. A file-tool call without a verified scoped identity still returns `Unauthorized` and opens no tab; `src/mcp/manager-http.test.ts:310` must keep passing.
3. The remote relay still resolves the calling harness from verified launch identity and replays a settled file result from its stored outcome; `src/remote/mcp-relay.test.ts:487` must keep passing.
4. The MCP tool registry, guard, editor save and rename paths, and web tab are unaffected by this description-only repair; `src/mcp/file-tools.test.ts:75` must keep passing.

## Assumptions

- `src/mcp/file-executor.ts:73` is the remote success return `return { text: \`Opened ${path.basename(target.relative)} in Janissary.\`, isError: false };`.
- `src/mcp/file-executor.ts:108` is the local success return `return { text: \`Opened ${path.basename(target.path)} in Janissary.\`, isError: false };`.
- `src/mcp/file-executor.ts:81` is the guard `if (identity === undefined) return { text: FILE_UNAUTHORIZED, isError: true };`.
- `src/remote/mcp-relay.test.ts:487` is `relays an open call with the harness resolved from the verified launch identity`, `:504` is `relays an edit call with its 1-based line and reattaches a re-sent in-flight call`, and `:531` is `replays a settled file open from its stored result without opening a second tab`.
- The Proposal's relay line numbers `7652`, `7669` and `7696` exceed this head's 709-line `src/remote/mcp-relay.test.ts`; the verified declarations at `487`, `504` and `531` replace them.
- `src/mcp/file-executor.ts:70`, `:105`, `:78` and `src/remote/mcp-relay.test.ts:435`, `:452`, `:479` resolve to unrelated code at this head, which is why the citation is stale.

## Existing functionality

1. The live PR body is the artifact to correct; read it with `gh pr view <reference> --json body` and write the full revised text to `./temp/pr-body.md`.
2. `gh pr edit <reference> --body-file ./temp/pr-body.md` is the existing publication path named by the task; the body file ends in a single trailing newline so the stored body keeps its original tail.
3. The plan-promotion and backlog-removal mechanics in `ai/tasks/feature/work-pull-request-issue.md` give this description-only fix a change to ship: the plan moves to `product/plans/complete/` and the recorded backlog entry is removed.
4. The earlier repair's plan `product/plans/complete/repoint-stale-file-target-description-anchors.md` records the four file-target anchors that must stay as they are.

## Implementation steps

1. Confirm the PR is open and on its recorded head, read the live body, and verify the eight stale anchor tokens against the checked-out files, rejecting any replacement line that does not exist. Check with `npm --silent run check:diff -- --quiet` (the diff-scoped `$janissary/scripts/run.mjs check-diff` loop).
2. Write the fix plan under `product/plans/draft/`, rate it, and move it to `product/plans/ready/`. Check with `npm --silent run check:diff -- --quiet` (the diff-scoped `$janissary/scripts/run.mjs check-diff` loop).
3. Promote the plan to `product/plans/complete/` and remove only the resolved first entry from `product/backlog/pull-request.md`, leaving the remaining entry byte-for-byte unchanged. Check with `npm --silent run check:diff -- --quiet` (the diff-scoped `$janissary/scripts/run.mjs check-diff` loop).
4. Commit and push those repository changes to the existing head branch, then build `./temp/pr-body.md` from the live body with only the confirmation, Unauthorized, and relay anchor tokens replaced and apply it with `gh pr edit --body-file ./temp/pr-body.md`; read the body back to confirm. Check with `npm --silent run check:diff -- --quiet` (the diff-scoped `$janissary/scripts/run.mjs check-diff` loop).

Observable result: the confirmation sentence reads `src/mcp/file-executor.ts:73` and `src/mcp/file-executor.ts:108`, the Unauthorized citations read `src/mcp/file-executor.ts:81`, and the relay citations read `src/remote/mcp-relay.test.ts:487`, `:504` and `:531`.

## Tests

No new automated tests: this is a documentation-only repair to the PR body, with no application behavior changed. Verify by reading each new anchor at the PR head as the testing practices prescribe for documentation-only plans. No files under `ai/` receive automated coverage.

## Out of scope

No source, test, spec, help page, user or developer documentation, pending plan, PR title, or other description paragraph changes. The four file-target anchors repointed by the earlier repair stay exactly as they are. No refiling to `product/backlog/documentation.md` is needed: the resolved entry does not ask for a documentation-tree change. The remaining backlog entry stays as it is, and the PR stays open and unmerged.

## Verification

Run `npm --silent run check:diff -- --quiet` (the `$janissary/scripts/run.mjs check-diff` loop) after each change. Then read `src/mcp/file-executor.ts:73`, `:81`, `:108` and `src/remote/mcp-relay.test.ts:487`, `:504`, `:531` at HEAD and confirm each named return, guard, or test proves the sentence that cites it; read the live body again and confirm no other token changed. Finally confirm the PR is still `OPEN` and its `headRefOid` equals local `HEAD`. An incomplete edit would leave a callback close at a confirmation anchor, a closing brace at the Unauthorized anchor, or a question-replay assertion at a file-tool relay anchor.
