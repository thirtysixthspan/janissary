# Recheck every plain-text editor reference at serve time

**Complexity: 5/10** — ~14 added lines, 5 production files, 7 requirements (p=5.19)

## Goal

The serve-time text policy currently picks references by the editor opener's declared extension list. A Markdown or extensionless file opened in the plain-text editor through `edit`, Edit as text, or a harness reference is therefore served without the recheck even though the spec promises it for every file the plain-text editor handles. Make the recheck follow the references that actually belong to a plain-text editor tab, whatever their extension or served content type, without touching binary range serving.

## Requirements

1. A registered reference held by a plain-text editor tab is checked against the editor's text policy again when it is served, whatever content type it is served as — JSON, XML, and Markdown included — and whichever route opened that tab.
2. A `text/markdown` editor reference whose target later becomes invalid UTF-8 or gains NUL bytes is refused with HTTP 403 and `Not a text file` instead of being streamed as a document.
3. A Markdown editor reference just over the editor ceiling is refused before its body is read, with HTTP 403 and text containing `limit 16 MB`.
4. The stat 404 guard stays ahead of the recheck, so a registered editor reference whose target disappeared answers not found.
5. References to binary types such as video and images keep their byte-range serving and are never rechecked.
6. A registered reference that no plain-text editor tab holds, such as a rendered Markdown tab or a plugin view, keeps its current serving behavior.
7. The existing text, JSON, awaited-read, size-refusal, 404, range, and video cases keep passing unchanged.

## Design decisions

- Derive the editor signal from open tab records rather than from extensions or content types. Every route into the plain-text editor ends in an `EditorView` whose `url` is its registered reference, so the tab record covers `edit`, Edit as text, synced editors, and harness references without enumerating a list that can go stale.
- Keep `EXTENSIONS` solely as the opener's claim list and remove `isEditorTextFile`, so no caller can mistake the declaration for a serve-time editor test.
- Pass the signal explicitly from the controller through the static file server into `serveOpenFile` as a boolean that defaults to false, so direct callers and non-editor registrations keep today's behavior.
- Keep the awaited classifier, its size-first refusal, the 404 ordering, and the binary range path unchanged.

## Preserved behavior

1. Text references still serve with 200 and their body — `refuses a resolved reference at serve time once its target stops meeting the text policy` in `src/open/route.test.ts`.
2. JSON editor references still get the recheck — `refuses an application/json editor reference once its target stops meeting the text policy` in `src/open/route.test.ts`.
3. The recheck still avoids a synchronous whole-file read — `rechecks a text reference without a synchronous whole-file read` in `src/open/route.test.ts`.
4. An oversized reference is still refused before any body read — `refuses a just-over-ceiling text reference before reading its body` in `src/open/route.test.ts`.
5. Video references still get byte-range serving — `keeps serving a video reference with its original status and body` in `src/open/route.test.ts`.
6. A missing target still answers not found — `answers 404 when the registered file no longer exists` in `src/open/route.test.ts`.
7. Satisfiable ranges still answer 206 with the requested slice — `answers a satisfiable Range with 206, Content-Range, and just that slice` in `src/open/route.test.ts`.

## Assumptions

1. `src/tab/types.ts:142` — `url: string;` on `EditorView`: every plain-text editor tab holds the reference it registered, so `tabs.some((tab) => tab.editor?.url === reference)` is the complete set of editor references.
2. `src/tab/open-editor-tab.ts:22` — `releaseFileReference(target.openFiles, view.url)`: a deduplicated editor open releases the duplicate reference while the surviving tab keeps its own URL, so the tab record remains authoritative.
3. `src/open/route.ts:46` — `if (isEditorTextFile(filePath))` is the only serve-time editor gate today, and it reads the opener's claim list rather than tab state.
4. `src/controller.ts:90` — `openFilePath(id: string)` is the existing allow-list lookup already handed to the static server by `src/index.ts:77`, so an adjacent editor predicate can travel the same path.
5. `src/openers/editor.ts:15` — `const EXTENSIONS = [` is the opener's declared claim list, used for dispatch; Markdown is deliberately absent because `edit` forces the editor.

## Existing functionality

1. `src/mcp/file-target.ts:33` — `export async function classifyTextFileAsync(` is the awaited classifier and is reused unchanged.
2. `src/file-write/bounded-read.ts` — `readBoundedEditorFileAsync` already refuses on stat size before an awaited body read, so the size-first guarantee is reused.
3. `src/open/route.ts:39` — the `stat` guard already answers 404 before any recheck.
4. `src/open/route.ts:54` — `parseByteRange` already owns range serving and needs no change.
5. `src/serve-static.ts:65` — `serveOpenFile(request, res, filePath, {` is the single production call site that can forward the new signal.

## Implementation steps

1. Land the old gate's replacement and its removal together, since neither compiles alone. Add `openFileIsEditor(id: string): boolean` to `src/controller.ts`, comparing `/open/<id>` with each tab's `editor.url`. Wire it from `src/index.ts` into `staticFileServer` as an optional `openFileIsEditor` callback in `src/serve-static.ts`, forwarding `options.openFileIsEditor?.(id) ?? false` to the route. Give `serveOpenFile` in `src/open/route.ts` a default-false `editorReference: boolean`, gate the awaited `classifyTextFileAsync` recheck on it, and leave the stat 404 guard, range path, and full-body path otherwise untouched. Remove `isEditorTextFile` from `src/openers/editor.ts`, leaving `EXTENSIONS` as the opener's claim list. Adapt the existing editor-policy cases in `src/open/route.test.ts` that rely on the recheck to pass the new flag explicitly so they still simulate editor references; their assertions do not change, and the video case leaves the flag false. Checkpoint: `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet`).
2. Update the serving paragraph in `product/specs/open.md` so the promised recheck covers every reference belonging to the plain-text editor, whatever content type, extension, or route opened it. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
3. Add the tests described in Tests below. Checkpoint: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/open/route.test.ts`: extend the local `fetchRange` helper with an optional editor flag that defaults to false. The existing editor-policy cases that rely on the recheck pass true and keep their assertions; every other existing case stays byte-for-byte unchanged. Add a `notes.md` editor reference served as `text/markdown` whose target becomes invalid UTF-8 and assert 403 with `Not a text file`; a just-over-ceiling `notes.md` editor reference and assert 403 with `limit 16 MB` and no awaited `readFile`; the same Markdown target served without the flag and assert 200 with its body; and an editor reference whose target is missing and assert 404 before any recheck. These cover requirements 2, 3, 4, and 6.
- `src/controller.test.ts`: add a case where an editor tab holds a Markdown reference and `openFileIsEditor` answers true, while a reference registered with no editor tab answers false. This covers requirement 1 and pins the signal to tab state.
- `src/index.test.ts`: extend the `serve` helper with an optional `openFileIsEditor` callback and add a case where the static server forwards true for an invalid-UTF-8 Markdown file and answers 403. This pins the wiring from requirement 1 through the production call site.

## Out of scope

- No change to the editor 16 MiB ceiling, the separate 5 MiB workspace write policy, plugin content types, or the opener registry.
- No change to command names, flags, key bindings, help pages, or user and developer documentation.
- No description correction and no other backlog entry.

## Verification

`$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet`) after each step, plus all new and existing cases in `src/open/route.test.ts`, `src/controller.test.ts`, and `src/index.test.ts`. Manual check on a scratch instance: `edit notes.md` on a file that has become invalid UTF-8 reports a load failure rather than showing corrupt text, `open notes.md` still renders its Markdown tab, a video tab still seeks, and a deleted editor target reports not found.
