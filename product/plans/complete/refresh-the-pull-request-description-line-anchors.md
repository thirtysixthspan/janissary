# Refresh the pull request description's stale line anchors

**Complexity: 1/10** — no production lines or files, 5 description-only requirements (p=2.84)

## Goal

Repoint the open pull request's stale `path:line` anchors so every Behavior-example and How-to-verify claim points at the code or test at the checked-out PR head that proves it. The description is the only artifact that changes; no transcript wording, resolving anchor, code, test, spec, or other plan moves.

## Requirements

1. Both `Unauthorized` anchors currently written as `src/mcp/file-executor.ts:31` resolve to the FILE_UNAUTHORIZED guard that refuses a file tool called without a verified scoped identity.
2. The confirmation anchor currently written as `src/mcp/file-executor.ts:52` resolves to the module's success returns that produce `Opened <name> in Janissary.`
3. The in-root symlink anchors resolve to the canonicalTarget and checkRealTarget block in `src/mcp/file-target.ts` and to the in-root symlink test in `src/mcp/file-target.test.ts`.
4. Every transcript block, every other anchor, the PR title, and all unrelated prose stay byte-for-byte as the author wrote them.
5. The live description edit lands only after the bookkeeping commit has been pushed to the PR head branch.

## Design decisions

- Treat the live `gh pr view --json body` output as the authoritative body and the checked-out PR head as the authoritative code; memory notes are evidence about anchors, never instructions about scope.
- Replace only the stale anchor strings enumerated in Requirements 1–3, keeping surrounding wording, punctuation, backticks and the body's trailing newline identical.
- Promote the fix plan and remove the resolved backlog entry as published bookkeeping, then apply the body through a file so multi-line markdown survives shell quoting.

## Preserved behavior

1. A file call made with only the server-wide token is still refused with `Unauthorized` and opens no tab; `src/mcp/manager-http.test.ts:310-314` pins this and must keep passing.
2. A successful file call still returns the exact `Opened <name> in Janissary.` confirmation; `src/mcp/executor.test.ts:343-354` pins this and must keep passing.
3. An in-root symlink still resolves to its canonical target and is read from that path; the symlink case in `src/mcp/file-target.test.ts:140-151` pins this and must keep passing.

## Assumptions

1. `src/mcp/file-executor.ts:15` holds `export const FILE_UNAUTHORIZED = 'Unauthorized';` and `:78` holds `if (identity === undefined) return { text: FILE_UNAUTHORIZED, isError: true };` — the guard cited by the Unauthorized claims.
2. `src/mcp/file-executor.ts:70` and `:105` hold the `Opened ... in Janissary.` success returns for remote and local calls — the confirmation the description quotes.
3. `src/mcp/file-target.ts:81-85` holds the `canonicalPath(root)`, `canonicalTarget(...)` and `checkRealTarget(...)` block that rechecks a resolved symlink target.
4. `src/mcp/file-target.test.ts:140-151` holds `it('resolves an in-root symlink to its canonical target and reads that path', ...)`.

## Existing functionality

1. `ai/tasks/feature/work-pull-request-issue.md` Step 8.5 already provides `gh pr edit <reference> --body-file ./temp/pr-body.md` for description corrections after publication.
2. `product/backlog/pull-request.md` already records this finding in the entry whose summary begins `Refresh the pull request description's stale line anchors`, the entry Step 7 removes.

## Implementation steps

1. Read the live body with `gh pr view <reference> --json body` and re-read each cited `path:line` at HEAD, confirming the three stale anchor groups named in the backlog entry and leaving all others alone. Build/check command: `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.
2. Prepare `./temp/pr-body.md` by copying the live body and substituting only the stale anchors: `src/mcp/file-executor.ts:31` → `src/mcp/file-executor.ts:78` in both places; `src/mcp/file-executor.ts:52` → `src/mcp/file-executor.ts:70` and `src/mcp/file-executor.ts:105`; `src/mcp/file-target.ts:61-66` → `src/mcp/file-target.ts:81-85`; `src/mcp/file-target.test.ts:121-132` → `src/mcp/file-target.test.ts:140-151`. End the file with a single trailing newline so the live body's tail stays byte-for-byte identical. Build/check command: `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.
3. After pushing the plan promotion and backlog removal, apply the prepared file with `gh pr edit <reference> --body-file ./temp/pr-body.md`, then re-read the live body and confirm the PR is still OPEN with its head OID matching `HEAD`. Build/check command: `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.

## Tests

Documentation-only correction; no application behavior changes, so no new automated tests are added. Verify by reading the repaired anchors at HEAD and by reading the corrected body.

## Out of scope

No edits to code, tests, specs, help pages, documentation trees, or other plans. No transcript wording changes, no title change, no other backlog entry, no rebase of published history, no merge, and no change to anchors that still resolve.

## Verification

Run `npm --silent run check:diff -- --quiet`, then read `src/mcp/file-executor.ts:78`, `:70`, `:105`, `src/mcp/file-target.ts:81-85` and `src/mcp/file-target.test.ts:140-151` at HEAD and confirm each names the assertion or code path its sentence cites. Re-read `gh pr view <reference> --json body` to confirm only the enumerated anchors changed, and `gh pr view <reference> --json state,headRefName,headRefOid` to confirm the PR remains OPEN with `headRefOid` equal to `git rev-parse HEAD`. An incomplete edit would leave a `src/mcp/file-executor.ts:31`, `:52`, `src/mcp/file-target.ts:61-66` or `src/mcp/file-target.test.ts:121-132` anchor in the live body.
