# Raise the plain-text editor ceiling to 16 MiB and add the editor text policy

**Complexity: 4/10** — ~60 added lines across 4 files with 3 requirements and 7 scenarios (p=4.94).

Source plan: `./product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md`. Depends on: none.

## Goal

Let a text file up to 16 MiB open in the plain-text editor, and establish the shared policy that decides on the host owning a file whether an in-app open may read its body: a regular file holding valid UTF-8 without NUL bytes, of at most 16 MiB, refused before any body read. The separate typed workspace write tool stays at its own 5 MiB ceiling.

## Requirements

1. `EDITOR_MAX_BYTES` in `src/openers/editor.ts:10` is 16 MiB, and `editorSizeRefusal` at line 23 renders `limit 16 MB` in its text.
2. The opener refuses a file above the ceiling from its `statSync` size before registering a file reference or opening a tab; exactly 16 MiB opens and one byte over is refused.
3. A regular file holding valid UTF-8 without NUL bytes is text, including an empty file and a file without an extension. A directory, invalid UTF-8, a NUL byte, or an unreadable body is refused with the existing workspace file reasons.
4. The editor's size check comes from a parameterized bounded-read helper placed beside `readBoundedRegularFile`, with the ceiling passed in and its oversized reason mapped to the editor refusal wording. The existing helper and its `File too large (>5 MB)` literal stay unchanged for the workspace tools.

## Design decisions

- Change `EDITOR_MAX_BYTES` in place rather than introduce a second ceiling. `editorSizeRefusal` already formats from it, so the wording follows; `humanSize(16 MiB)` renders `16 MB` because `value.toFixed(value >= 10 ? 0 : 1)` drops the decimal above 10 (`src/openers/size.ts:8`).
- Leave `FILE_POLICY_MAX_BYTES` at 5 MiB (`src/file-read/policy.ts:9`) and leave `readBoundedRegularFile` (`src/file-write/bounded-read.ts:5`) untouched. Add a parameterized sibling that takes the ceiling and remaps its reason; the editor path uses the sibling, workspace tools keep the original.
- Reuse the fatal UTF-8 decoder and NUL rule in `decodeText` (`src/file-read/read.ts:30`). It is module-private today, so export it additively and call it from the editor policy instead of writing a second decoder.
- Refuse on `statSync` size before any read, mirroring `openInEditor` (`src/openers/editor.ts:31`), so a large body is never transferred or cached.
- Return a `FileOperationResult` from the parameterized helper just as `readBoundedRegularFile` does, and keep the editor entry guarded by `existsSync`: `readBoundedRegularFile` calls `statSync` directly and throws on a missing path, so the new helper must not be handed a path that was never checked. A missing target is handled as `newFile` by the open flow, not by this reader.
- Keep the runscript editor on the same ceiling by leaving its `editorSizeRefusal` call in `src/plugins/runscript-topic-actions.ts:49` intact; it reads the shared constant.

## Preserved behavior

1. The typed workspace write tool keeps refusing invalid UTF-8 and an oversized buffer above 5 MiB; raising the editor ceiling must never raise that tool's limit. Keep `refuses invalid UTF-8 and an oversized buffer` in `src/file-navigator/filesystem-port-policy.test.ts` passing.

## Assumptions

1. `src/openers/editor.ts:10` defines `export const EDITOR_MAX_BYTES = 2 * 1024 * 1024;`, the constant to raise.
2. `src/openers/size.ts:8` contains `value.toFixed(value >= 10 ? 0 : 1)`, so `humanSize(16 * 1024 * 1024)` is `16 MB`.
3. `src/file-read/read.ts:30` defines `function decodeText(bytes: Buffer)` with `new TextDecoder('utf-8', { fatal: true })` and a `text.includes('\u{0}')` check.
4. `src/file-read/policy.ts:9` defines `export const FILE_POLICY_MAX_BYTES = 5 * 1024 * 1024;` separately from the editor ceiling.
5. `src/file-write/bounded-read.ts:5` defines `readBoundedRegularFile`, with `File too large (>5 MB)` hardcoded at lines 8 and 10.

## Existing functionality

1. `src/openers/editor.ts:31` `openInEditor` — calls `editorSizeRefusal` from `statSync` size before `context.registerFile`; the pattern the editor policy keeps.
2. `src/file-read/read.ts:30` `decodeText` — the fatal UTF-8 plus NUL rule; export it for reuse.
3. `src/file-write/bounded-read.ts:5` `readBoundedRegularFile` — type and size checks on one file handle; the model for the parameterized sibling.
4. `src/openers/size.ts:2` `humanSize` — formats the size shown in the refusal.
5. `src/plugins/runscript-topic-actions.ts:49` `editorRefusal` — the second consumer of `editorSizeRefusal`, which inherits the new constant without a code change.

## Implementation steps

1. Change the constant at `src/openers/editor.ts:10` to 16 MiB. Update the exact assertion at `src/openers/editor.test.ts:84` so it expects `edit: big.txt is 16 MB — too large to edit in-app (limit 16 MB).`, and add boundary cases for exactly 16 MiB and one byte over that assert no file registration on refusal. Also update the two oversized-runscript tests in `src/plugins/runscript-topic-actions.test.ts` to build a file above the new ceiling and expect the `limit 16 MB` wording: they pin `editorSizeRefusal` through `src/plugins/runscript-topic-actions.ts:49`, which inherits the raised constant, so their old 2 MiB fixtures would otherwise open instead of being refused. Update the three `two-megabyte limit` statements in `product/specs/scripts-tab.md` to `sixteen-megabyte limit` because the runscript size refusal wording describes the ceiling this step raises; no other spec states the editor ceiling. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Add an `export` to `decodeText` in `src/file-read/read.ts:30` and add the parameterized bounded-read helper in `src/file-write/bounded-read.ts`, leaving `readBoundedRegularFile` and its reason literal as they are. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Route the editor path through the new helper in `src/openers/editor.ts` and keep `src/plugins/runscript-topic-actions.ts` on the shared constant. Add colocated tests for regular file, directory, invalid UTF-8, NUL, empty and extensionless inputs plus the ceiling and reason mapping. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The plain-text editor tab at `web/src/editor/EditorTab.tsx` is unchanged. The only visible difference is that a file up to 16 MiB now loads; above it, the issuing transcript shows `edit: <name> is <size> — too large to edit in-app (limit 16 MB).` and no tab is created.

## Tests

- `src/openers/editor.test.ts` — exactly 16 MiB accepted, one byte over refused with the exact `limit 16 MB` text and no registration. Covers requirements 1–2.
- `src/open/file-manager.test.ts` — the oversized edit case uses a body above the new ceiling and is refused before an editor tab opens. Covers requirement 2.
- A colocated test beside the new helper — regular file, directory, invalid UTF-8, NUL, empty file, extensionless file, a missing path handled by the caller, and the parameterized ceiling and mapped reason. Covers requirements 3–4.
- `src/file-navigator/filesystem-port-policy.test.ts` — keep `refuses invalid UTF-8 and an oversized buffer` passing (Preserved behavior 1).

## Out of scope

- Raising the typed workspace write tool's 5 MiB ceiling.
- Partial reads, streaming, or a read-only viewer for files above 16 MiB.
- Any MCP tool behavior; this subplan only establishes the local editor policy the later tools reuse.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch project create a 16 MiB `notes.txt` and run `open notes.txt`: the editor opens and its metadata row shows `16 MB`. Create a 16 MiB plus one byte file and run `open big.txt`: the transcript shows `edit: big.txt is 16 MB — too large to edit in-app (limit 16 MB).` with no tab. Run `edit notes.txt:3` to confirm the ordinary line flow is unaffected.
