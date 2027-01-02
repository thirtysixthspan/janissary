# Fix three minor media-tab review findings on PR 2898
**Complexity: 4/10** — ~50 added production lines, 2 production files, 6 requirements, 8 scenarios (p=5.12)

## Goal

Resolve the one recorded grouped entry in `product/backlog/pull-request.md` on PR 2898, “Three minor findings: a matching cached remote media copy over the editor size limit is refused from the file navigator instead of reused, the authorizeFileTarget success tests expect the temporary-directory spelling instead of the canonical path, and the far-side chunk read re-derives its authorization setup and re-canonicalizes on every chunk instead of once per copy.” The first finding restores the already-specified navigator reuse for an over-limit matching cached copy, the second makes the authorization tests expect the canonical path they are promised, and the third stops a multi-chunk remote copy from re-deriving its far-side authorization setup and duplicate canonicalization on every chunk, all on the same branch with the PR left open.

## Requirements

1. Opening remote media from the file navigator reuses its cached copy when the row size and rounded modification time still match, even when that size is over the 16 MiB editor limit: no transfer, no rewrite, and the existing media route runs on the cached file.
2. An over-limit remote file whose cached copy does not match, or which has no reusable cached copy, keeps the current editor-size refusal through the existing note or notification path, with no transfer and nothing opened.
3. The `authorizeFileTarget` success cases — an in-root file, an in-root link, a missing in-root target, and a non-text in-root file — expect the canonical path returned by authorization and pass where `os.tmpdir()` traverses a symlink, with `authorizeFileTarget` itself unchanged.
4. A multi-chunk remote copy derives its far-side chunk authorization setup — the canonical served root and the home-secret anchors behind the requested-target check — once per copy, at its first chunk, instead of once per chunk; a new copy at offset 0 derives a fresh setup.
5. Every chunk still canonicalizes its requested target exactly once and evaluates the containment, secret, and protected verdicts from that one canonical spelling, so a target swapped to a secret, protected, or outside location between chunks is refused on the later chunk with the existing `${failure}: ${path}.` text.
6. Every existing `read-file-chunk` answer is unchanged: chunk bytes, size, and rounded modification time from one open handle; the missing, under-a-regular-file, directory, FIFO, loop, secret, protected, clone, and in-clone answers; and valid/decode/result-decoder behavior.

## Design decisions

- In `readAcceptedRemoteFile`, test the reusable cached copy before the editor-size refusal, but only on the path that already supplies a reusable file (a media `open`): a matching row size and rounded modification time return the cached copy, and every other case keeps the current refusal-then-transfer order.
- Make the test helper in `src/mcp/file/target.test.ts` return the canonical temp root (`realpathSync(mkdtempSync(...))`, the pattern in `src/file/read/canonical.test.ts`), so every target built from it is already the canonical spelling authorization returns; no production code in `src/mcp/file/target.ts` changes.
- Cache only the authorization setup in `src/remote/filesystem/read-file-chunk-operation.ts`, keyed by served root and requested path: the canonical root plus the `createRealTargetCheck` closure whose home-secret anchors are resolved at construction. Offset 0 always builds a fresh setup, a later chunk of the same copy reuses it, a short final read evicts it, a refused or unopenable chunk evicts it, and the cache is cleared when it would grow past a small bound so an abandoned copy cannot retain setups indefinitely. Add one concise comment stating that scope: setup cached per copy, target verdict re-evaluated per chunk.
- Per chunk, resolve the requested target once with `tryCanonicalPathMissingLeaf` and use that one spelling for both verdicts: an undefined result is the existing outside-workspace refusal (the loop and other non-missing failures the requested-target check already answers outside), otherwise the cached real-target check runs first and the protected check derives its relative spelling from the same canonical root and target, keeping the existing clone-prefix stripping and precedence.
- State the over-limit matching-reuse boundary in the remote-trees section of `product/specs/file-navigator-tab.md`, where the reuse sentence already stands unqualified; make no spec change for the test-spelling or chunk-setup findings, whose observable behavior is unchanged.

## Preserved behavior

1. A remote media row whose size and rounded modification time match its cached copy is reused without a second transfer, and a changed row is transferred again and republished at the new modification time; pinned by `reuses an unchanged cached remote media copy instead of transferring and rewriting it` and `transfers a changed remote media file again and republishes it at the new modification time` in `src/file/navigator/manager/files.test.ts`.
2. A remote media file opened for editing as text, and an unchanged remote non-media file, are still transferred on every open; pinned by `still transfers a remote media file opened for editing as text` and `still transfers an unchanged remote non-media file opened through the navigator` in `src/file/navigator/manager/files.test.ts`.
3. `authorizeFileTarget` still refuses escaping, secret, protected, outside-link, and missing-root targets with the same kinds and reasons and reads no body; pinned by the refusal cases in the `authorizeFileTarget` and `authorizeFileTarget unresolvable kind` describes in `src/mcp/file/target.test.ts`, and a missing media target is still authorized at its canonical spelling by `authorizes a missing media target instead of answering unresolvable`.
4. Chunk reads still refuse a secret file by its own path and through a link, a protected file by its own path and through a link, Janissary state and a protected clone segment, and a self-referencing link as outside the workspace, reading no bytes; pinned by `refuses a secret file by its own path and through a link, reading no bytes`, `refuses a protected file by its own path and through a link, reading no bytes`, `refuses a link to Janissary state and a protected clone segment`, and `refuses a self-referencing media link as outside the workspace, reading no bytes` in `src/remote/filesystem/read-file-chunk-operation.test.ts`.
5. Chunk reads still answer first, middle, and last chunks with the same bytes, size, and rounded modification time, answer a missing nested path and a target under a regular file with the no-such-file refusal for the path as sent, and read files inside a `.janissary/workspace/<clone>` clone normally; pinned by `answers the first, middle and last chunks of a binary file larger than two chunks`, `answers a missing nested path with the path as sent`, `answers a target under a regular file with the no such file refusal for the path as sent`, `reads a file inside a clone under .janissary normally`, and `refuses a link inside a clone to the clone protected file` in `src/remote/filesystem/read-file-chunk-operation.test.ts`.

## Assumptions

1. `src/file/navigator/manager/files.ts:43` — `const refusal = size === undefined ? undefined : editorSizeRefusal(path.basename(relPath), size);` with the refusal returned at lines 44–48 before the cache check at line 49 settles the ordering this fix reverses for a matching reusable copy only.
2. `src/file/navigator/manager/files.ts:85` — `const mediaOpen = command === 'open' && isMediaFile(relPath);` settles that a reusable file is supplied only for a media open, so reordering cannot bypass the editor limit for an edit or a non-media open.
3. `src/openers/editor.ts:11` — `export const EDITOR_MAX_BYTES = 16 * 1024 * 1024;` settles the limit the over-limit cases are built against.
4. `src/file/navigator/remote/file-cache.ts:51` — `export function cachedRemoteCopyMatches(file: string, size: number, modifiedMs: number): boolean {` settles the size-and-rounded-time match definition the reuse already uses.
5. `src/mcp/file/target.ts:87` — `const realTarget = tryCanonicalPathMissingLeaf(lexical);` with `path: realTarget` returned at line 104 settles that authorization answers the canonical spelling, so the test helper, not the production function, is wrong.
6. `src/mcp/file/target.test.ts:38` — `dir = mkdtempSync(path.join(tmpdir(), 'janus-file-target-'));` settles the symlinked-tempdir spelling every success expectation is built from.
7. `src/remote/filesystem/read-file-chunk-operation.ts:30` — `const failure = createRequestedTargetCheck(context.root)(args.path)` settles that the setup is rebuilt per chunk today, and line 14, `const relative = path.relative(canonicalPath(root), canonicalPathOrSelf(path.resolve(root, requested)));`, settles the duplicate canonicalization after it.
8. `src/file/read/policy.ts:70` — `export function createRealTargetCheck(realRoot: string): (realTarget: string) => FilePolicyFailure | undefined {` with anchors resolved at line 71 settles that building the check, not calling it, is the per-chunk setup cost.
9. `src/mcp/file/remote-media.ts:53` — `const first = await tool.port.readFileChunk(tool.root, relPath, 0);` and the sequential loop at lines 64–71 settle that a copy is offset 0 followed by increasing offsets for one path, which is what “once per copy” keys on.

## Existing functionality

1. `cachedRemoteCopyMatches` in `src/file/navigator/remote/file-cache.ts:51` and `rememberRemoteFile` at line 62 — the match test and write-back recording the cached branch of `openNavigatorFile` already uses, reused unchanged.
2. `editorSizeRefusal` in `src/openers/editor.ts:24` — the existing refusal text and limit, kept for every non-matching case.
3. `canonicalPath` and `tryCanonicalPathMissingLeaf` in `src/file/read/canonical.ts:7` and line 40 — the one canonicalization and its missing-only policy, reused for the per-chunk target spelling.
4. `createRealTargetCheck` in `src/file/read/policy.ts:70` — the setup whose construction resolves home-secret anchors once; cached per copy instead of rebuilt per chunk.
5. `checkProtectedPath` in `src/file/read/policy.ts:100` — the protected-segment predicate the chunk operation already applies to the canonical relative spelling after clone-prefix stripping.
6. `realpathSync(mkdtempSync(...))` roots in `src/file/read/canonical.test.ts:13` and `src/file/read/policy.test.ts:14` — the established canonical-temp-root test pattern the target suite adopts.

## Implementation steps

First fix the navigator order in `src/file/navigator/manager/files.ts`: move the reusable-copy match ahead of the editor-size refusal in `readAcceptedRemoteFile`, leaving the refusal, transfer, and cached branches otherwise untouched, and add the over-limit matching and non-matching cases to `src/file/navigator/manager/files.test.ts`; run `$janissary/scripts/run.mjs check-diff` and confirm the matching over-limit copy opens from cache while a non-matching over-limit copy is still refused.

Next fix the target suite spelling in `src/mcp/file/target.test.ts`: have `tempRoot()` store the `realpathSync` spelling of its mkdtemp directory, leaving every expectation and `src/mcp/file/target.ts` untouched; run `$janissary/scripts/run.mjs check-diff`, then run the target suite once with a symlinked temporary directory as `TMPDIR` and confirm the four named success cases pass.

Then restructure the chunk authorization in `src/remote/filesystem/read-file-chunk-operation.ts`: add the per-copy setup cache keyed by root and path (fresh at offset 0, evicted on a short final read, on a refusal, and on an open failure, cleared past a small bound), compute each chunk's canonical target once with `tryCanonicalPathMissingLeaf`, run the cached real-target check and then the protected check from that same spelling, and keep the open, stat, read, and error composition exactly as today; add the multi-chunk canonicalization-count and swapped-link cases to `src/remote/filesystem/read-file-chunk-operation.test.ts`; run `$janissary/scripts/run.mjs check-diff` after this step so any changed refusal text or chunk answer fails immediately.

Finally add the over-limit matching-reuse sentence to the remote-trees section of `product/specs/file-navigator-tab.md`, promote this plan from `ready/` to `complete/`, remove the resolved grouped entry from `product/backlog/pull-request.md` (restoring the master skeleton when drained), and publish one commit to the same branch, leaving the PR open.

## Tests

- `src/file/navigator/manager/files.test.ts`: a cached media copy one byte over `EDITOR_MAX_BYTES` whose size and modification time match the row is reused with no read and one open of the cached file; a cached copy that does not match an over-limit row is refused through the note callback with no read and no open.
- `src/mcp/file/target.test.ts`: no new case — the four existing success cases (`authorizes an in-root file to its canonical path without reading its body`, `authorizes an in-root link to its canonical target`, `authorizes a missing target under an existing root without creating or reading it`, `authorizes a non-text in-root file without reading its body`) now build their targets from the canonical temp root and must pass under a symlinked `TMPDIR` as well as the default; they fail under a symlinked temporary directory before the fix.
- `src/remote/filesystem/read-file-chunk-operation.test.ts`: a three-chunk copy canonicalizes its target once per chunk with no setup re-derivation between chunks (counted through a mocked native realpath), and a link swapped from a regular file to a protected target after the first chunk is refused as protected on the next chunk; all existing refusal, clone, missing, and chunk-byte cases keep passing unchanged.
- Preserved-behavior suites listed above run through the diff check unchanged.

## Out of scope

- Transferring an uncached or changed over-limit remote media file from the navigator: the editor-size refusal stands for every non-matching case, and the chunked MCP copy route is unchanged.
- Changing `createRequestedTargetCheck` or `createRealTargetCheck` contracts for their other callers, or caching home-secret anchors beyond one chunk copy.
- Holding a chunk file handle open across requests or changing the `read-file-chunk` protocol, arguments, result, or version.
- Editing user or developer documentation under `documentation/`, or any `help/` page; no command, flag, or key binding changes, and no PR description correction is named by this entry.
- Changing the PR title or description; the reuse claim those findings quote already stands unqualified and becomes true for the over-limit matching case under this fix.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (as `npm --silent run check:diff -- --quiet` in this checkout) after each implementation step until clean. Then manually confirm: first, run the new navigator over-limit cases and observe the matching cached video open with no transfer while the non-matching case answers the editor-size refusal through its note, which fails as a refusal if the cache check stays behind the size refusal; second, run `src/mcp/file/target.test.ts` with `TMPDIR` pointed at a symlinked directory and observe all authorization success cases passing, where the four named cases fail before the fix; third, run the chunk operation suite and observe the multi-chunk count staying flat after the first chunk and the swapped protected link refused on its later chunk, which fails if either the setup is rebuilt per chunk or the verdict is cached with it.
