# Await a size-first text recheck when serving a registered file reference

**Complexity: 5/10** — ~25 added production lines across three small files, seven requirements and twelve test scenarios (p=5.32)

## Goal

Serving a registered text-file reference currently re-runs the editor's text policy with a synchronous whole-file read and decode on every request, so a large file blocks the event loop and roughly triples the bytes read while an editor reloads it. The goal is to keep the same serve-time refusals while doing that recheck with awaited file operations that decide from the file's size before reading its body, so a busy reference no longer stalls the server or its other tabs.

## Requirements

1. A registered reference to a file the plain-text editor handles is checked against the editor's text policy again when it is served, whatever content type it is served as, so JSON and XML references stay checked.
2. A reference whose target stops meeting the UTF-8 or NUL rule is answered with HTTP 403 and the body `Not a text file`, and no body bytes are written.
3. A reference whose target has grown past the editor's 16 MiB limit is answered with HTTP 403 carrying the editor's size-refusal text, decided from the stat size before its body is read.
4. The serve-time recheck reads and stats through awaited promises rather than synchronous whole-body calls, so it does not block the event loop.
5. A registered target that has disappeared still answers HTTP 404, with that stat guard running before the text recheck.
6. References to binary types such as video and images keep their byte-range serving and are not subjected to the text recheck.
7. The awaited classifier applies the same regular-file, ceiling, UTF-8 and NUL rules and the same refusal texts as the existing synchronous classifier used by MCP file-target resolution.

## Design decisions

- Add an awaited sibling of `readBoundedEditorFile` in `src/file-write/bounded-read.ts`, keeping the existing rule order and reason mapping but swapping the synchronous `statSync`/`readFileSync` for awaited `node:fs/promises` calls, so an over-limit or non-text target is refused before a body read. (Assumption 3, Assumption 5)
- Add `classifyTextFileAsync` beside `classifyTextFile` in `src/mcp/file-target.ts`, reusing `EDITOR_MAX_BYTES`, `editorSizeRefusal` and the same `FileTargetResult` shape; leave the synchronous classifier untouched for MCP resolution. (Assumption 2, Assumption 4)
- Keep `serveOpenFile`'s existing `isEditorTextFile` gate as the signal for which references get rechecked, so the editor's declared text extensions — not the response content type — decide, and video and image references stay exempt. (Assumption 1)
- Await the new classifier after the stat 404 guard and before any status or body is written, preserving the current refusal reasons byte for byte. (Assumption 6)
- Use two small additions to existing modules rather than a new module: both files stay far below the 200-line limit.

## Preserved behavior

1. A valid text reference still serves 200 with its whole body; the existing `registered editor reference policy` case `refuses a resolved reference at serve time once its target stops meeting the text policy` asserts the `before` response and must keep passing.
2. An invalid-UTF-8 reference still answers 403 with `Not a text file`; the same test's `after` assertions pin it.
3. A JSON editor reference is still rechecked despite an `application/json` content type; `refuses an application/json editor reference once its target stops meeting the text policy` pins it.
4. A binary video reference still serves its bytes with the original status; `keeps serving a video reference with its original status and body` pins it.
5. A missing registered target still answers 404; `answers 404 when the registered file no longer exists` pins the guard ahead of the recheck.
6. MCP file-target resolution still uses the synchronous classifier and reads the canonical path; `resolves an in-root symlink to its canonical target and reads that path` pins it.
7. The editor's own open path still uses the synchronous bounded read; `reads a regular text file` in `bounded-read.test.ts` pins it.

## Assumptions

1. `src/open/route.ts:46` — `if (isEditorTextFile(filePath))` is the current gate; the editor's extension set, not the content type, selects references for rechecking.
2. `src/openers/editor.ts:15-26` — `EXTENSIONS` contains `.json` and `.xml`, and `isEditorTextFile` case-folds with `path.extname(file).toLowerCase()`.
3. `src/file-write/bounded-read.ts:15-32` — `readBoundedEditorFile` checks stat type, then stat size, then a post-read byte length, then `decodeText`, with reasons `Not a text file`, the mapped size text, and `fileOperationReason(error)`.
4. `src/mcp/file-target.ts:26-31` — `classifyTextFile` derives the basename, maps size with `editorSizeRefusal`, and returns `{ ok: true, path, newFile: false }` or `{ ok: false, reason }`.
5. `src/file-read/read.ts:30` — `decodeText` is the shared fatal UTF-8 plus NUL rule and is exported for reuse.
6. `src/open/route.ts:38-44` — the `stat` guard answers 404 before the recheck, and the recheck precedes the range decision and the full-body `readFile`.

## Existing functionality

1. `readBoundedEditorFile` in `src/file-write/bounded-read.ts:15` — the rule order, reason mapping and error handling to mirror in the awaited variant.
2. `decodeText` in `src/file-read/read.ts:30` — the fatal UTF-8 and NUL text rule to call on the awaited buffer.
3. `EDITOR_MAX_BYTES` and `editorSizeRefusal` in `src/openers/editor.ts:11` and `:28` — the 16 MiB ceiling and the exact size-refusal wording.
4. `FileTargetResult` in `src/mcp/file-target.ts:8` — the result shape the awaited classifier returns.
5. `fakeRequest` and `fakeResponse` in `src/http-test-fixture.ts` — the real `Writable`-backed harness the route tests already use.

## Implementation steps

1. In `src/file-write/bounded-read.ts`, import `readFile` and `stat` from `node:fs/promises` alongside the existing synchronous imports, and add `readBoundedEditorFileAsync(realPath, maxBytes, tooLarge)` returning `Promise<FileOperationResult<string>>`. Mirror the synchronous function step for step: await `stat`, refuse a non-file with `Not a text file`, refuse `stats.size > maxBytes` with `tooLarge(stats.size)`, await `readFile`, recheck `byteLength`, decode with `decodeText`, and map thrown errors through `fileOperationReason`. Checkpoint: `$janissary/scripts/run.mjs check-diff` (the `npm --silent run check:diff -- --quiet` alias).
2. In `src/mcp/file-target.ts`, add `classifyTextFileAsync(filePath)` beside `classifyTextFile`. Use the same basename and `editorSizeRefusal` mapping, await `readBoundedEditorFileAsync` with `EDITOR_MAX_BYTES`, and return the same `FileTargetResult` values. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
3. In `src/open/route.ts`, replace the `classifyTextFile` import with `classifyTextFileAsync` and change the gated call to `const policy = await classifyTextFileAsync(filePath);`. Leave the stat 404 guard, the `isEditorTextFile` gate, the range branch and the 403 response untouched. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
4. In `product/specs/open.md`, extend the existing serve-time recheck paragraph with the observable consequence that an over-limit reference is decided from its size before the body is read, so a large reference is refused without stalling the server or the other tabs it serves. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
5. Add the tests described in `Tests` and keep the green checkpoint after each test file: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/file-write/bounded-read.test.ts` — new `readBoundedEditorFileAsync` block: reads a regular text file (Requirement 7), refuses invalid UTF-8 and NUL (Requirement 2), refuses a directory (Requirement 7), applies a parameterized ceiling before `readFile` is called (Requirements 3 and 4), and reports a missing path rather than throwing (preserved behavior 7). Record awaited `node:fs/promises.readFile` calls in a hoisted mock and assert no read for an over-limit target.
- `src/mcp/file-target.test.ts` — `classifyTextFileAsync` accepts a file at exactly 16 MiB and refuses one byte over with the size-refusal text before any awaited body read (Requirements 3 and 7); extend the existing file mock to record `node:fs/promises.readFile`.
- `src/open/route.test.ts` — keep the valid-text 200 and invalid-UTF-8 403 `Not a text file` case, the JSON recheck case and the video exemption case (Requirements 1, 2 and 6); add a case asserting a 200 text serve makes no `readFileSync` call for that path, which fails against the old synchronous classifier (Requirement 4); and add a just-over-ceiling text reference answered 403 with the size text while the tracked awaited `readFile` never receives that path (Requirements 3 and 4).

## Out of scope

- The synchronous `classifyTextFile` and the MCP open/edit file-target resolution that calls it.
- The editor's own open path through `openInEditor` and the synchronous `readBoundedEditorFile`.
- Byte-range serving, the 404 stat guard, the 416 and 500 paths, and the authenticated registered-file allow-list around the route.
- Any content-type-based recheck signal, and any change to the editor's declared text extensions.
- User and developer documentation trees, help pages, the PR title and the PR description.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` after each step; it must stay green for lint, typecheck and the related server tests.
- Concrete manual check: serve a registered `.txt` reference of `EDITOR_MAX_BYTES + 1` bytes from a scratch instance and confirm a 403 carrying the `limit 16 MB` refusal with no body, while a second tab loading a small file still responds normally; then replace it with a valid small `.txt` and confirm 200 with its exact contents. If the scratch instance cannot be started in this workspace, report that the diff-scoped automated checks covered the behavior instead.
