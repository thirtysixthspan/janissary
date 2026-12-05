# Carry the resolved authorization into MCP-opened editor tabs

**Complexity: 2/10** — ~7 added lines in one production file, 6 requirements, 4 test scenarios (p=4.29)

## Goal

An MCP `open` or `edit` call already resolves a requested path against the calling harness's root and verifies the launch identity, but the editor tab it opens drops both values. A missing target therefore opens as a plain new-file editor: its first save cannot create missing parent folders under the authorized root, skips exclusive creation, and auto-suffixes past a rival file instead of showing the overwrite prompt. Carry the values the executor already computed into the view so authorized new files take the create-on-first-save path.

## Requirements

1. Every editor view opened by an MCP file tool carries `authorizedRoot` equal to the harness root used to resolve the target and `sourceId` equal to the verified launch identity.
2. A missing target in a directory that does not yet exist opens as a new-file editor and creates neither the directory nor the file before the user saves.
3. The first save of such a view creates every missing parent folder under the authorized root and writes the buffer there.
4. If another process creates the target before that first save, the save raises `SAVE_CONFLICT_ERROR`, leaves the rival file's bytes and the unsaved draft untouched, and the usual overwrite prompt stays available.
5. A command-bar new-file editor keeps its auto-suffix first-save behavior and gains no authorization fields.
6. No opener or caller outside the MCP file executor gains authorization fields from this change.

## Design decisions

- Wrap `openEditorTab` in the file executor's existing narrow `OpenContext` instead of widening `OpenContext` or changing `openInEditor`. Only file-tool calls then carry the fields, and the published opener contract stays untouched (see `fileContext` in `src/mcp/file-executor.ts` and the capability rule in `ai/guidelines/plugins.md` §1).
- Reuse the `root` returned by `harnessFileRoot` and the `identity.sourceId` already verified in `createFileExecutor`. No new path resolution or containment check is introduced.
- Put the fields on the view for existing targets too, so one code path handles every file-tool open. The save path already branches only for a new file with an authorization root, so an existing file's saves are unchanged.

## Preserved behavior

1. An MCP open of an existing file still returns `Opened <name> in Janissary.` and focuses or deduplicates the same editor tab. Representative test: `src/mcp/executor.test.ts` "opens an authorized file for the verified launch with the exact confirmation".
2. An unverified, aborted, or refused file call still opens no tab. Representative test: `src/mcp/executor.test.ts` "returns the resolver reason for a refused target without opening a tab".
3. A command-bar untitled editor still auto-suffixes on a first-save collision. Representative test: `src/editor/save.test.ts` "auto-suffixes to untitled-2.md when untitled.md already exists".
4. A remote cached editor still forwards its cached authorization on every write. Representative test: `src/editor/save.test.ts` "writes to the record root and relPath with the cached authorization, finishing only on success".

## Assumptions

1. `src/mcp/file-executor.ts:28`: `const root = harnessFileRoot({ workspaceDir: tab?.workspaceDir }, managers.tab.launchDir);` is the root passed to `resolveFileTarget` on the next line, so it is the root the target was authorized against.
2. `src/tab/types.ts:175`: `authorizedRoot?: string;` and `sourceId?: string;` already exist on `EditorView`, and `src/tab/open-editor-tab.ts:31` stores the supplied view through `addEditorTab` without stripping fields.
3. `src/editor/save.ts:54`: `if (wasNewFile && authorizedRoot !== undefined)` selects the authorized first-save branch, whose collision paths throw `SAVE_CONFLICT_ERROR` at lines 93 and 96.
4. `src/mcp/file-executor.ts:24`: `identity` is defined only after verification, so `identity.sourceId` is the launch label belonging to this call.

## Existing functionality

1. `fileContext` in `src/mcp/file-executor.ts:12` builds the narrow context handed to `openInEditor`, and `openEditorTab` there delegates to `managers.tab.openEditorTab`.
2. `openInEditor` in `src/openers/editor.ts:32` builds the `EditorView` and sets `newFile` when the target does not exist.
3. `saveNewAuthorizedFile` in `src/editor/save.ts:85` resolves the mutation target, creates parents, exclusive-creates, and maps a collision to `SAVE_CONFLICT_ERROR`.
4. `setupMissing` in `src/editor/save.test.ts:478` already opens a view with `authorizedRoot` and pins the authorized first-save behavior, so the new tests only need to add the launch identity.

## Implementation steps

1. In `src/mcp/file-executor.ts`, extend `fileContext` with the resolved authorization and have its `openEditorTab` spread those fields into the view it passes to `managers.tab.openEditorTab`; pass `{ authorizedRoot: root, sourceId: identity.sourceId }` from `createFileExecutor` after `resolveFileTarget` succeeds. Observable result: an MCP-opened missing target such as `nested/new.txt` reports the harness root and launch label on its editor view, with no directory created until save. Build command: `$janissary/scripts/run.mjs check-diff` (the diff-scoped `npm --silent run check:diff -- --quiet` loop).
2. Leave `src/openers/types.ts`, `src/openers/editor.ts`, `src/tab/types.ts`, and `src/editor/save.ts` unchanged, then rerun the same build command to confirm the existing executor, editor-open, tab-open, and save suites still pass. Observable result: the confirmed file still opens with its exact message, and the untitled auto-suffix test still lands on `untitled-2.md`.

## Tests

1. `src/mcp/executor.test.ts`: open a missing `nested/new.txt` with the verified identity and assert the view carries `newFile: true`, the absolute path under the harness root, `authorizedRoot` equal to that root, and `sourceId: 'build'`, plus the exact confirmation text (requirements 1 and 2). Add a companion assertion on an existing-file open so both target kinds carry the fields (requirement 1). Without the fix, the first assertion fails because the view has neither field.
2. `src/editor/save.test.ts`: let the `setupMissing` helper take an optional `sourceId` and pass it onto the view. Add one test that a first save of such a view creates the nested folders and file, and one that a rival-created target raises `SAVE_CONFLICT_ERROR` while leaving the rival bytes and draft intact (requirements 3 and 4). These pin the branch the fix now feeds.

## Out of scope

- No change to `OpenContext`, `openInEditor`, or any non-MCP opener.
- No remote file handler for the MCP tools and no protocol or wire changes.
- No new containment, protected-path, or size checks; no recomputation of the resolved target.
- No help, user documentation, or developer documentation edits.
- No change to the pull request description or title.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet`) after each change; lint, typecheck, and the related server tests must stay green. Manual check on a scratch instance with a harness workspace: call MCP `open` on a missing `nested/note.txt`, confirm the editor opens with size "unknown" and no `nested` directory exists, type and save, then confirm the folder and file appear. Recreate the case with another process writing `nested/note.txt` first; the first save must show the overwrite prompt rather than silently writing `note-2.txt`. If no scratch harness is available, report that the manual check could not run and rely on the pinned tests.
