# Qualify the missing-target claim in the PR description as local-only

**Complexity: 1/10** — description-only: 0 production lines, 0 production files, 4 stated requirements, no automated scenarios or new units (p=2.71).

## Goal

The pull request body currently states without qualification that an authorized missing target opens as a clean new-file editor and is created, with its parent folders, only on the first explicit save. That is true for a local harness but false for a remote one: the remote file executor reads the source-host body through its navigator port before any editor exists, so a missing source-host file is reported as an error and no editor opens. The description should say which harness the clean-editor behavior belongs to and state the remote case, so a reviewer or harness author is not led to expect a remote new-file editor that the implementation deliberately does not provide.

## Requirements

1. The What section's authorized-missing-target sentence must attribute the clean new-file editor and first-explicit-save creation to a local harness.
2. The What section must add one short sentence stating that a remote harness reports a missing source-host file instead of opening a new-file editor.
3. Every other paragraph, transcript, anchor, and How to verify step in the pull request body must remain byte-for-byte unchanged, including the local steps that already demonstrate this behavior.
4. No code, test, spec, help page, other plan, or documentation-tree file changes; the only repository writes are this fix plan and the removal of the resolved backlog entry.

## Design decisions

- Correct the live description only, after the plan and backlog change are committed and pushed, using `gh pr edit --body-file ./temp/pr-body.md` so a failed earlier step cannot leave the PR describing work that is not on its branch.
- Build the body file from the live `gh pr view <reference> --json body` output and change only the one What-section sentence plus the one added sentence; `gh pr edit` replaces the body wholesale, so preserving the rest is this fix's job.
- Leave change-set statistics, commit SHAs, and the PR title out of the corrected text.
- Leave the deliberate remote limitation in the implementation untouched; make the description match it rather than changing behavior.
- Keep the local proof where it already is: the nested-edit and missing-open executor cases and the authorized-first-save save cases. No new automated test is needed because no application behavior changes.

## Preserved behavior

1. A local authorized missing edit target still opens a clean new-file editor carrying the harness root and launch identity; the regression this guards against is the executor refusing the missing target or dropping its authorization. Representative existing test: `src/mcp/executor.test.ts` — `carries the harness root and launch identity into a new-file editor for a missing nested edit target`.
2. A local authorized missing edit target is still created with its parent folders only on the first explicit save, not when the editor opens; the regression is creation on open or an exclusive-create collision that truncates a rival file. Representative existing test: `src/editor/save.test.ts` — `creates neither the nested folders nor the file until the first explicit save`.
3. A remote harness's file tools still read through its navigator port and report a failed source-host read as an error result with no tab; the regression is a remote missing target silently opening an empty new-file editor. Representative existing test: `src/remote/serve-file-navigator.test.ts` — `answers as an error when the operation rejects`.

## Assumptions

1. `src/mcp/executor.test.ts:357` — `carries the harness root and launch identity into a new-file editor for a missing nested edit target` pins the local edit-on-missing behavior.
2. `src/mcp/executor.test.ts:369` — `refuses an open on a missing authorized target without opening a tab` expects `no such file`, so the same missing target behaves differently for `open` and `edit`.
3. `src/editor/save.test.ts:492` — `creates neither the nested folders nor the file until the first explicit save` pins first-save creation.
4. `src/mcp/file-executor.ts:38` — `openRemoteFile` resolves the target, builds a `refusal` holder, and at line 69 returns `refusal.text` as an error result when the navigator reports a refusal.
5. `src/file-navigator/manager/files.ts:37` — `readAcceptedRemoteFile` ends with `return await filesystem.readFile(root, relPath)`, so the remote body is read before `materializeRemoteFile` can create an editor.
6. `src/remote/serve-file-navigator.test.ts:750` — `answers as an error when the operation rejects` pins that a rejected far-side `read-file` becomes an error reply with no result.

## Existing functionality

1. `src/mcp/file-executor.ts:99-101` — `managers.openFile.openResolved(identity.sourceId, target.path, context, { editorOnly: true, line, refuseMissing: toolName === OPEN_TOOL })` already separates local `open` (refuse missing) from local `edit` (new-file editor); the description only needs to reflect it.
2. `src/mcp/file-executor.ts:55-68` — `openRemoteFile` passes `note` into `openNavigatorFile` so a remote refusal reaches the tool result rather than a notification; reuse that path, no new plumbing.
3. `src/file-navigator/manager/files.ts:25-38` — `readAcceptedRemoteFile` applies the source-host size refusal before the body read and routes refusals through `note`; the existing remote read path already refuses a missing source file before any editor is created.

## Implementation steps

1. Confirm the branch is the recorded PR head and the PR is open, then check out and pull that head and prepare dependencies with only Steps 2 and 3 of `prepare-workspace.md`. Build command: `npm --silent run check:diff -- --quiet` (equivalently `$janissary/scripts/run.mjs check-diff`).
2. Read the live body with `gh pr view <reference> --json body`. Locate the What-section paragraph containing `An authorized missing target opens as a clean new-file editor and is created, with its parent folders, only on the first explicit save.` This paragraph is the only prose edit. Build command: `npm --silent run check:diff -- --quiet`.
3. Write `./temp/pr-body.md` from that body, changing only the located sentence so it attributes the clean-editor and first-save creation to a local harness, and adding one short sentence that a remote harness reports a missing source-host file instead of opening a new-file editor. Observable result: the paragraph reads, in substance, `A local harness's authorized missing target opens as a clean new-file editor and is created, with its parent folders, only on the first explicit save. A remote harness reports a missing source-host file instead of opening a new-file editor.` Build command: `npm --silent run check:diff -- --quiet`.
4. Promote the plan from `draft/` to `complete/` and remove only the resolved entry from `product/backlog/pull-request.md`, leaving the other entries byte-for-byte unchanged. Build command: `npm --silent run check:diff -- --quiet`.
5. Commit, push to the same head branch, and only then run `gh pr edit <reference> --body-file ./temp/pr-body.md`. Confirm the PR is still open and its head OID matches local HEAD. Build command: `npm --silent run check:diff -- --quiet`.

## Tests

Documentation-only description correction; no application behavior changes and no new automated tests. Verify by reading the revised What section against the original body and confirming that only the two named sentences changed. The existing tests named in Preserved behavior are read as the proof that the described local and remote behavior is real, not re-run as new coverage. Run `npm --silent run check:diff -- --quiet` after each change.

## Out of scope

- Any code, test, spec, help page, or documentation-tree change.
- Any change to the PR title, to paragraphs other than the one What-section sentence, to any transcript, anchor, or How to verify step.
- Changing the deliberate remote limitation to make the old, unqualified description true.
- Merging, closing, force-pushing, or retargeting the pull request.

## Verification

- Run `npm --silent run check:diff -- --quiet` (equivalently `$janissary/scripts/run.mjs check-diff`) after each change; no lint, typecheck, or test failure is introduced.
- Read `./temp/pr-body.md` against the live body captured by `gh pr view <reference> --json body`: the missing-target sentence is local-only, one short remote sentence follows it, and every other paragraph, transcript, anchor, and How to verify step is byte-for-byte unchanged. An incomplete edit shows the old unqualified sentence, an extra remote claim in another paragraph, or a shifted anchor.
- After `gh pr edit`, read the live body again and confirm it matches `./temp/pr-body.md`, and confirm with `gh pr view <reference> --json state,headRefName,headRefOid,url` that the PR is still `OPEN`, on `feat-mcp-open-edit-file-tools`, with `headRefOid` equal to local `git rev-parse HEAD`.
