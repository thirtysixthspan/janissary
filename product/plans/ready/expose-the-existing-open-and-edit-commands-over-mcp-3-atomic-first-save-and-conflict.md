# Create missing MCP editor targets atomically on first save

**Complexity: 5/10** — ~90 added lines across 6 files with 5 requirements and 10 scenarios (p=5.58).

Source plan: `./product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md`. Depends on: `expose-the-existing-open-and-edit-commands-over-mcp-1-editor-ceiling-and-text-policy.md`, `expose-the-existing-open-and-edit-commands-over-mcp-2-editor-policy-wiring-and-types.md`.

## Goal

Let an editor opened on a missing authorized target stay clean and empty until the user's first explicit save, then create the file and its missing parent folders on the selected host atomically. If another process creates the file first, keep both that file and the unsaved draft and show the existing overwrite prompt instead of silently replacing anything.

## Requirements

1. An editor opened on a missing authorized target starts with an empty clean buffer; neither the file nor its parent folders exist until the first explicit save.
2. The first save creates the target and any missing parent folders inside the authorized root on the host that owns the target. A later ordinary save writes the existing file.
3. If another process creates the file before the first save commits, the create is refused atomically, the externally created file and the in-memory draft both remain, and the existing `OverwriteConflictDialog` shows `This file changed on disk. Overwrite it with your changes?`. `Overwrite` applies the draft; `Cancel` or Escape leaves the buffer dirty and returns focus to it.
4. The first-save publish is atomic and policy-checked: it never leaves a partial file, never creates a folder outside the authorized root, and rechecks containment, secret and protected-path rules at write time.
5. An explicit overwrite of a newly created target is distinguishable from an ordinary first save, so it can replace the file without colliding with its own create-if-absent check.

## Design decisions

- Reuse `EditorView.newFile` (`src/tab/types.ts:153`) as the mark of a missing target and the expected-hash signal from `SaveCoordinator` (`web/src/editor/save-coordinator.ts:35`): an ordinary first save carries `contentHash('')`, while the overwrite prompt's own save omits `expectedHash` (`src/editor/save.ts:20`). An overwrite retry must bypass the exclusive branch or it collides with the file it just created.
- Add an exported exclusive-create helper beside `atomicWriteFile` in `src/atomic-write.ts`. The existing `replaceAtomically` at line 10 is private and `renameSync` overwrites, so the helper uses flag `wx` and returns false on `EEXIST`, following `createPidFile` in `src/pid-lock-file.ts:10`.
- Resolve the target with `resolveMutationTarget` in `src/file-write/target.ts:130` and pass a root-relative path: `checkLexicalPath` in `src/file-read/policy.ts:62` refuses absolute requested paths. Use `createTargetParents` at `src/file-write/target.ts:152` to create parents and return the rechecked canonical destination to publish to.
- Map a create collision to `SAVE_CONFLICT_ERROR` in `src/editor/save-conflict.ts:7`, which the client already turns into the overwrite prompt (`web/src/editor/useEditorFile.ts:58`). Do not introduce a new dialog or a new error literal.
- Leave `saveFile`'s remote branch at `src/editor/save.ts:42` in place; the atomic local create is the selected-host path, and the remote write-back route is the next subplan.

## Preserved behavior

1. None found. The command-bar new-file path keeps its own behavior and is verified in the tab-placement subplan.

## Assumptions

1. `src/tab/types.ts:153` documents `newFile?: boolean` as set when a path did not exist at open time and cleared once saved.
2. `web/src/editor/save-coordinator.ts:35` computes `expectedHash` for an ordinary save and omits it for an explicit overwrite, as described in `src/editor/save.ts:20`.
3. `src/atomic-write.ts:10` defines private `replaceAtomically`, and line 22 exports `atomicWriteFile`; neither offers create-if-absent.
4. `src/file-write/target.ts:130` defines `resolveMutationTarget(root, requested)` and line 152 `createTargetParents(target)`.
5. `src/file-read/policy.ts:62` begins `if (path.isAbsolute(requested)) return 'Outside the workspace';`.

## Existing functionality

1. `src/file-write/target.ts:152` `createTargetParents` — creates missing folders and returns the rechecked destination.
2. `src/atomic-write.ts:22` `atomicWriteFile` — same-directory staged write; the model for the new exclusive helper.
3. `src/pid-lock-file.ts:10` `createPidFile` — the `wx` flag and `EEXIST` precedent.
4. `src/editor/save-conflict.ts:7` `SAVE_CONFLICT_ERROR` and `contentHash` — the existing conflict signal.
5. `web/src/editor/overwrite-conflict-dialog` entry `OverwriteConflictDialog` used at `web/src/editor/EditorTab.tsx:207` — the existing prompt with the required wording.
6. `src/editor/save.ts:23` `saveFile` — the single editor save entry to extend.
7. `src/file-write/filesystem.ts:31` `writeEncoded` — calls `createTargetParents` and publishes to the returned canonical destination, the pattern the first-save path follows.

## Implementation steps

1. Add the exclusive-create helper to `src/atomic-write.ts` and a colocated test proving it returns false on an existing file and leaves that file's bytes untouched. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Extend `saveFile` in `src/editor/save.ts` so a `newFile` first save resolves the requested target through `resolveMutationTarget`, creates parents with `createTargetParents`, and publishes to the rechecked canonical destination with the exclusive helper, as `writeEncoded` in `src/file-write/filesystem.ts:31` does; map `EEXIST` to `SAVE_CONFLICT_ERROR` and leave the draft intact on refusal. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Keep the explicit-overwrite path in `web/src/editor/useEditorFile.ts:133` sending no `expectedHash`, and make the first-save branch in `saveFile` skip exclusivity for that case so the retry lands. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. Add tests in `src/editor/save.test.ts` for no file before save, nested parent creation, atomic collision leaving external bytes and draft intact, and overwrite retry succeeding. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A missing target opens the existing clean empty editor documented in `web/src/editor/useEditorFile.ts:90`, with the name field focus flow unchanged.
2. A first-save collision shows `OverwriteConflictDialog` at `web/src/editor/EditorTab.tsx:207` with `This file changed on disk. Overwrite it with your changes?`. `Overwrite` applies the draft; `Cancel` or Escape leaves it dirty and hands focus back to the buffer through `refocusBuffer`.

## Tests

- `src/editor/save.test.ts` — empty editor before save, parent creation, atomic collision keeping both copies, overwrite retry, and policy refusal for a protected target. Covers requirements 1–5.
- `src/atomic-write.test.ts` — exclusive create succeeds once, returns false on `EEXIST`, and never truncates. Covers requirements 3–4.
- A colocated target-policy test — a relative target inside the root resolves, an absolute target and an escaping or protected target are refused before any parent is created. Covers requirement 4.
- `web/src/editor/EditorTab.test.tsx` — the existing conflict dialog wording and focus return after Cancel. Covers requirement 3.

## Out of scope

- Remote write-back and port lifecycle; the next subplan owns them.
- MCP tool registration and the `open`/`edit` arguments.
- A new conflict dialog or a new error literal.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch project call `edit nested/new.txt`, confirm neither `nested/` nor the file exists, type text and save, then confirm both exist on disk with the typed content. Repeat with `nested/conflict.txt`, create the file independently before saving, and confirm the `This file changed on disk. Overwrite it with your changes?` prompt; Cancel must preserve the external bytes and the unsaved draft.
