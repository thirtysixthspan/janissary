# Add additive editor-policy fields to server, cache and wire types

**Complexity: 2/10** — ~30 added lines across 4 files with 2 requirements and 2 scenarios (p=4.22).

Source plan: `./product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md`. Depends on: `expose-the-existing-open-and-edit-commands-over-mcp-1-editor-ceiling-and-text-policy.md`.

## Goal

Put the data shapes in place for carrying an authorized root and a source identity with an MCP-opened editor, without changing any runtime behavior. Every new field is optional and has no production writer yet, so this additive step leaves the tree green and gives the later save, relay and tool subplans a stable shape to build on.

## Requirements

1. The server's editor view carries optional `authorizedRoot?: string` and `sourceId?: string` fields naming the authorized root on the source host and the identity that owns the file; no tab created by the existing command bar sets them.
2. A cached remote-file record carries the same two fields, and the remote `write-file` arguments carry an optional `editor?: { authorizedRoot: string; sourceId: string }` field that decodes to exactly the keys it carries. The typed workspace write policy and the conflict policy stay distinct.

## Design decisions

- Add optional fields only. An optional field with no writer cannot break an existing constructor or comparison, so no consumer migration is needed in this step.
- Keep the new editor identity on the server tab and in the cache record rather than in a new label-keyed map: the tab is the state owner (`architecture-principles.md` §2) and the cache record already follows the owning port (`src/file-navigator/remote/file-cache.ts:47`).
- Do not widen `FileWritePolicy` (`src/file-write/types.ts:1`). The write descriptor already accepts an optional policy, so add `editor?: { authorizedRoot: string; sourceId: string }` to the `write-file` frame arguments and decode it when present. This avoids the silent misroute where `LocalFileSystemPort.writeFile` falls through its `'tool-text'` branch (`src/file-navigator/filesystem-port.ts:200`) to the ordinary write. `sourceId` is the launch identity already present on the verified scoped bearer, not a caller-supplied label.
- Keep the bulk conflict policy in `argument-checks.ts:71` untouched; it governs move and paste, not editor writes.
- Do not add a protocol version bump here. The wire shape only gains an optional field, which an older peer can drop; the version bump lands with the relay subplan that depends on it.

## Preserved behavior

1. None found. No existing behavior is touched; the new fields are optional and unwritten.

## Assumptions

1. `src/tab/types.ts:138` defines `export type EditorView = { ... }` with optional `line`, `lineRequest`, `newFile` and `sync` fields, the pattern for the new optional fields.
2. `src/file-navigator/remote/file-cache.ts:7` defines `export type RemoteFileRecord = { filesystem, root, relPath, label }`, the record to extend.
3. `src/remote/protocol-frames.ts:63` defines the `'write-file'` arguments as `{ path: string; content: string; expectedHash?: string; policy?: FileWritePolicy }`.
4. `src/remote/filesystem/write-file-operation.ts:10` decodes a field only when it is present, so an added optional field can follow the same idiom.
5. `src/file-write/types.ts:1` defines `export type FileWritePolicy = 'tool-text';`, which stays as it is.

## Existing functionality

1. `src/tab/types.ts:138` `EditorView` — the server-owned editor payload to extend.
2. `src/file-navigator/remote/file-cache.ts:7` `RemoteFileRecord` — the per-cached-file record to extend.
3. `src/remote/protocol-frames.ts:40` `RemoteFilesystemArgumentsByOperation` — the single grammar for operation arguments; add the optional field at the `write-file` entry.
4. `src/remote/filesystem/write-file-operation.ts:6` `writeFileOperation` — the descriptor whose decoder sets the precedent for optional-field decoding.

## Implementation steps

1. Add the optional `authorizedRoot` and `sourceId` fields to `EditorView` in `src/tab/types.ts` and to `RemoteFileRecord` in `src/file-navigator/remote/file-cache.ts`. Leave every constructor and consumer as it is. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Add the optional `editor` field to the `'write-file'` arguments in `src/remote/protocol-frames.ts` and to the decoder in `src/remote/filesystem/write-file-operation.ts`, emitting it only when present. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Add a colocated decoder test that passes the new field and asserts the decoded keys are exactly the ones supplied, plus a case without it that decodes as before. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. None. The added fields are server-only type data and do not change a rendered surface.

## Tests

- `src/remote/filesystem/operations.test.ts` — extend the existing key-exactness case for `write-file` with the new optional field present and absent, so a field that is dropped or over-emitted fails. Covers requirement 2.
- `src/file-navigator/remote/file-cache.test.ts` — keep the existing record assertions passing with the added optional field; no new behavior yet. Covers requirements 1–2.

## Out of scope

- Writing the new fields from any production caller.
- Enforcing the editor policy on read or save.
- A protocol version bump or a change to `FileWritePolicy`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `src/tab/types.ts`, `src/file-navigator/remote/file-cache.ts`, `src/remote/protocol-frames.ts` and `src/remote/filesystem/write-file-operation.ts` together and confirm every new field is optional, no existing literal constructs them, and the `write-file` decoder emits `authorizedRoot` and `sourceId` only when the `editor` field was supplied. Confirm an editor view built by the command path in `src/open/file-manager.ts:195` still type-checks with both fields absent, and that `mcp` still prints `tools: question, memory, web`.
