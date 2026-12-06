# Correct step 20's reload wording

**Complexity: 1/10** — no production code changes; three requirements, no new test scenarios (p=2.56)

## Goal

PR 2324's How to verify step 20 tells a tester to expect `Not a text file` in the editor after reloading a reference whose target stopped being text. The editor actually renders `Failed to load notes.txt`, while `Not a text file` is only the 403 HTTP body. Correct that one Expect clause so the manual check matches what a tester sees, without changing any other part of the PR description or the product's behavior.

## Requirements

1. Step 20's Expect clause names `Failed to load notes.txt` as the load failure the editor renders after reloading the invalid-UTF-8 `notes.txt` reference.
2. The same Expect clause states that `Not a text file` is the 403 HTTP response body, distinct from the editor's rendered message.
3. The clause keeps the `limit 16 MB` oversized-reference expectation and the four existing `src/open/route.test.ts` anchors, and no other paragraph of the PR body changes.

## Design decisions

- Correct the PR description only: the code already produces both strings at their own layers, and existing tests pin each, so no source or test change is in scope.
- Keep the step's `Do` line, its number and heading, the `### Additional test cases` section, the title, every other How to verify step, the transcripts, and the screenshots paragraph byte-for-byte; `gh pr edit --body-file` replaces the whole body, so the corrected file must carry all of it.
- Apply the description edit after the commit is pushed, so a later failure cannot leave the PR describing work that is not on its branch.

## Preserved behavior

1. The `/open/<id>` route answers 403 with `Not a text file` for an editor reference that stopped being text; `src/open/route.test.ts:197-209` pins the status and body and must keep passing.
2. The plain-text editor renders `Failed to load notes.txt` when a read fails; `web/src/editor/useEditorFile.test.ts:68` pins the rendered load error and must keep passing.
3. A just-over-ceiling editor reference is refused with `limit 16 MB` before any body read; `src/open/route.test.ts:237-246` pins the status, body and zero reads and must keep passing.

## Assumptions

1. `src/open/route.ts:51` writes `policy.reason` into the 403 response, and `classifyTextFileAsync` returns `Not a text file` for invalid UTF-8 — settled by reading the route and the test at `src/open/route.test.ts:208`.
2. `web/src/editor/useEditorFile.ts:108` sets `Failed to load ${name}` for any failed read, so a tester sees the filename, not the HTTP reason — settled by that line and `web/src/editor/useEditorFile.test.ts:68`.
3. The PR body fetched from GitHub is the source of truth for the corrected file; its last line ends with a single newline, so the written file ends the same way.

## Existing functionality

1. `src/open/route.ts#serveOpenFile` re-applies the text policy for editor references at serve time and answers 403 with the policy reason at line 51 — reused as-is; no code change.
2. `web/src/editor/useEditorFile.ts#useEditorFile` renders `Failed to load ${name}` on a failed read at line 108 — reused as-is; no code change.
3. `src/open/route.test.ts` and `web/src/editor/useEditorFile.test.ts` already pin the two strings at their respective layers, so the regression guard the proposal asks for already exists.

## Implementation steps

1. Write `./product/plans/draft/correct-step-20-reload-wording.md`, rate it, and move it to `./product/plans/ready/`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Verify the two strings against `src/open/route.ts:51` and `web/src/editor/useEditorFile.ts:108` and confirm the existing tests pin them. No production file is edited. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Promote the plan to `./product/plans/complete/` and remove the resolved entry from `./product/backlog/pull-request.md`, restoring the exact master skeleton because it was the only entry. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Commit the plan and backlog changes and push to `feat-mcp-open-edit-file-tools`. Build command: `$janissary/scripts/run.mjs check-diff`.
5. Fetch the live body with `gh pr view <reference> --json body`, write the full body to `./temp/pr-body.md` with only step 20's Expect clause corrected, and apply it with `gh pr edit <reference> --body-file ./temp/pr-body.md`. The corrected clause reads:

```
Expect: the editor reports a load failure with `Failed to load notes.txt` while the 403 response body is `Not a text file`, the oversized reference is refused with `limit 16 MB` from its size before a body read, while a video reference and a Markdown reference not held by an editor still serve (`src/open/route.test.ts:197-209`; `src/open/route.test.ts:237-246`; `src/open/route.test.ts:273`; `src/open/route.test.ts:289`).
```

Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

No new test is added: the plan changes no application behavior. The two strings the corrected clause distinguishes are already pinned by `src/open/route.test.ts:197-209` (403 status and `Not a text file` body) and `web/src/editor/useEditorFile.test.ts:68` (`Failed to load notes.txt` in the editor). Run `npm --silent run check:diff -- --quiet` after each documentation change; it reports that no checks apply to the changed files.

## Out of scope

- Changing source, tests, specs, or help pages: the product behavior is already correct, and only the PR description is wrong.
- Editing the PR title, any other How to verify step, the transcripts, the `### Additional test cases` section, or the screenshots paragraph.
- Merging, closing, force-pushing, or retargeting PR 2324.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` after each change; it should report no checks apply to the changed markdown files and no failures.
2. Re-fetch the body with `gh pr view <reference> --json body --jq .body` and confirm step 20 now reads `Failed to load notes.txt` for the editor and `Not a text file` for the 403 body, that `limit 16 MB` and all four anchors are intact, and that every other section is unchanged.
3. Confirm the PR is still OPEN and its `headRefOid` matches local `HEAD`.
