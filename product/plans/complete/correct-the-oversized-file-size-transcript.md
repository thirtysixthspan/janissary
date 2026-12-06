# Correct the oversized-file size transcript in the pull request description

**Complexity: 1/10** — no production lines or files (lines_added=0, files_edited=0) and three description-only requirements give p=2.56; the plan, backlog, and PR-body edits touch no runtime code.

## Goal

Correct the single oversized-file refusal transcript in pull request #2324's Behavior examples so it quotes the exact wording the code emits. The description is a live GitHub artifact; the code, tests, and specs are already correct, so the only edit is one quoted line. The pull request stays open and no other claim in its body changes.

## Requirements

1. The Behavior examples transcript for an oversized target reads `edit: big.txt is 16 MB — too large to edit in-app (limit 16 MB).`, replacing the `16.0 MB` rendering of the file size. This comes from the resolved backlog entry's Proposal and is verified against `editorSizeRefusal` in `src/openers/editor.ts:24-28` and `humanSize` in `src/openers/size.ts:2-9`.
2. Every other paragraph of the pull request body, its title, the existing anchor to `src/mcp/executor.test.ts`, and the refusal wording in code stay byte-for-byte unchanged. The Proposal says to keep the anchor, not to change the test or the refusal wording, and to edit no other description claim.
3. The correction is applied only after the bookkeeping changes are pushed to the existing head branch, so the live description never anticipates work that is not on the branch.

## Design decisions

- Correct only the live pull request body; make no production code change. The Proposal states the correction changes no code and cannot regress behavior, and the code is already the ground truth for the wording.
- Write the full revised body to `./temp/pr-body.md` and apply it with `gh pr edit --body-file`, as the work-item task Step 8 sub-step 5 requires, so every paragraph the author wrote survives verbatim while the one quoted line changes.
- Leave change-set statistics out of the corrected paragraph; the transcript carries none, and the task's guideline keeps counts and commit SHAs out of description text.
- Update no functional spec. `product/specs/pull-request-updating.md` already requires every Behavior example transcript to name the code path or test assertion that proves it, and no spec states the text of this pull request's body; adding one would expand scope beyond the named work item.
- Update no help page. No command, flag, or key binding changes.
- Promote the fix plan and remove only the resolved backlog entry, leaving the other two entries byte-for-byte unchanged.

## Preserved behavior

1. The editor's oversized-file refusal text stays exactly as implemented: `editorSizeRefusal` at `src/openers/editor.ts:24-28` renders both `EDITOR_MAX_BYTES` plus one byte and the ceiling through `humanSize`, which produces `16 MB` with no decimal. Representative existing test `src/openers/editor.test.ts` "editorSizeRefusal returns the refusal text only above the editor size limit" pins the exact string and must keep passing.
2. The MCP file-tool size refusal and its description anchor stay intact. Representative existing test `src/mcp/executor.test.ts` "returns the editor size refusal for an oversized target without opening a tab" asserts the `limit 16 MB` fragment and must keep passing.

## Assumptions

- `EDITOR_MAX_BYTES` is `16 * 1024 * 1024` at `src/openers/editor.ts:11`, and `humanSize` formats with `value.toFixed(value >= 10 ? 0 : 1)` at `src/openers/size.ts:8`, so both 16 MiB and 16 MiB plus one byte render as `16 MB`. This is settled by the code and by `src/openers/editor.test.ts:81-84`.
- Pull request #2324 is open against `master` on head branch `feat-mcp-open-edit-file-tools`, confirmed by `gh pr view` and by the verified feature-map identity entry.
- The resolved entry's Proposal is the starting point, with its quoted wording verified against the code rather than trusted at face value.

## Existing functionality

- `editorSizeRefusal` at `src/openers/editor.ts:24-28` already produces the refusal string; reuse its exact output as the transcript text without editing the function.
- `src/openers/editor.test.ts:81-84` already pins the exact `16 MB` string for a file one byte over the ceiling; it is the authority for the corrected wording.
- The work-item task's `gh pr edit --body-file ./temp/pr-body.md` path, also used by `scripts/pr-create-pr.sh`, is the existing mechanism for applying a full-body correction safely.

## Implementation steps

1. Write this plan in `./product/plans/draft/`, rate it with the complexity task, add the complexity line directly under the title, and move it with plain `mv` to `./product/plans/ready/`. Build command: `npm --silent run check:diff -- --quiet`.
2. Promote the plan with plain `mv` to `./product/plans/complete/` and remove only the resolved entry from `./product/backlog/pull-request.md` — its lead `*` bullet through its `Proposal` paragraph and separating blank lines — leaving the other two entries byte-for-byte unchanged. No source, test, spec, help, or documentation file is edited. Build command: `npm --silent run check:diff -- --quiet`.
3. Commit the plan and backlog changes with a Conventional Commits subject, then push to the existing head branch `feat-mcp-open-edit-file-tools`. No force-push, merge, title edit, or branch change.
4. After the push, read the current body with `gh pr view <reference> --json body`, write it verbatim to `./temp/pr-body.md` with only the oversized-file transcript changed from `16.0 MB` to `16 MB`, and apply it with `gh pr edit <reference> --body-file ./temp/pr-body.md`. Build command: `npm --silent run check:diff -- --quiet`.

## Tests

No new automated tests. The fix changes no application behavior and no source file, so there is no regression to reproduce. Verify the wording by reading `src/openers/editor.ts:24-28` and `src/openers/size.ts:2-9` and the exact-string assertion at `src/openers/editor.test.ts:81-84`. Verify the description by comparing the applied body against the pre-edit body and confirming exactly one substitution: `16.0 MB` becomes `16 MB` in the quoted refusal. The existing `src/mcp/executor.test.ts` size-refusal test and the other backlog entries must remain untouched.

## Out of scope

- Production code, tests, functional specs, help pages, and user or developer documentation.
- The pull request title, the test and its anchor, and every description paragraph other than the one quoted line.
- The other two entries in `product/backlog/pull-request.md`.
- Merging, closing, force-pushing, or moving to another branch.

## Verification

Automated: `npm --silent run check:diff -- --quiet` after each implementation step; it must stay green with no source changes.

Manual: `gh pr view <reference> --json body` shows the oversized-file transcript reading `edit: big.txt is 16 MB — too large to edit in-app (limit 16 MB).` with every other paragraph byte-for-byte as the author wrote it; `gh pr view <reference> --json state,headRefName,headRefOid,url` shows the pull request still `OPEN`, on head branch `feat-mcp-open-edit-file-tools`, with `headRefOid` equal to local `git rev-parse HEAD`. Reading `product/backlog/pull-request.md` shows the two unresolved entries unchanged.
