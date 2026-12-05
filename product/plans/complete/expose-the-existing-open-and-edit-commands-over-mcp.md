# Expose open and edit for text files over MCP

**Complexity: 8/10** — about 550 added lines across work touching 35 existing production files, with 38 behavioral and compatibility requirements (p=8.52).

## Goal

Let a local or remote harness show a text file in the user's local Janissary UI and let the user edit the file on its original host.

## Requirements

1. Support local and remote harnesses, per “this feature should work for harnesses hosted locally or remotely.”
2. Open in-app tabs in the local UI, per “but only open tabs on the local UI.”
3. Limit the feature to text files, per “only handle text files in this plan feature.”
4. Resolve relative paths on the harness's host from its workspace root or, for a harness without a workspace clone, its project root, per “Root-relative and in-root absolute paths.”
5. Accept an absolute file path on the harness's host when its resolved target stays within that authorized root, per “Root-relative and in-root absolute paths.”
6. Advertise an MCP tool named `open` with a literal `path` field. It shows an existing text file in the local editor, per “Use the local Janissary editor for both tools.”
7. Advertise an MCP tool named `edit` with a literal `path` and optional positive whole-number `line`, per “open and edit with named fields” and “Jump to a line in the text editor.”
8. Open an existing text file in the plain-text editor, per “Edit a text file should open an editor tab for the provided file.”
9. Report a missing file for `open`, matching the existing file-existence check in `product/specs/open.md`.
10. Open a clean, empty editor when an authorized edit target is missing on either host, per “Open an empty editor for either host.”
11. Create the target on the selected host when the user first saves that buffer, per “create the file at the requested path when the user first saves.”
12. Create any missing parent folders inside the authorized root on that first explicit save, per “Create missing parent folders.”
13. If another process creates the file first, retain the file and draft and show the existing `Overwrite` and `Cancel` dialog, per “Ask before replacing the file.”
14. Save a text editor backed by a remote file to that file on its own host, per “Save back to the remote workspace.”
15. If a remote save fails, keep the editor open with its unsaved draft and report the error through the existing editor with a notification, per “If the remote write fails, keep the draft open and dirty.”
16. Raise the plain-text editor's file size ceiling to 16 MiB, per “up the editor file size limit to 16 MiB.”
17. Transfer an accepted remote file into the local editor's cache, with the ordinary remote save route back to the source host, per “no more [streaming] in this plan.”
18. Refuse an in-app open or edit above 16 MiB on the source host before reading or transferring the file body, per “Report the editor limit.”
19. Return `Opened <name> in Janissary.` after creating or focusing the tab, per “One-line action confirmation.”
20. Return an MCP error result with a short reason when the action is refused or fails, per “Failures use the existing MCP error result and a short reason.” Use the MCP SDK's input-validation result for malformed calls. Use `Unauthorized` for a shared bearer calling a file tool, the existing workspace file reasons for invalid targets, and `editorSizeRefusal` for oversized files, with `limit 16 MB` in the text.
21. Stop a cancelled request before it opens a tab. Leave the tab in place after it opens, per “Stop before the tab opens or handoff begins.”
22. If the calling remote harness closes, keep the editor and its draft visible and refuse further writes through the released port with `The remote connection ended.`, per “End write-back with the harness.” Reuse the wording in `src/file-navigator/remote/port-requests.ts:22`.
23. Classify text using the existing workspace file rule. A regular file containing valid UTF-8 without NUL bytes is text, including an empty file or a file without an extension.
24. Reject paths that fail the existing workspace containment, secret, or protected-path rules before registering a file reference or creating a tab. Apply those rules to later save and rename operations on an MCP-opened editor.
25. If a different authorized harness opens the same remote file after its original harness has closed, focus the existing editor and retain its draft and unavailable write-back state, per “Focus the old editor and keep write-back unavailable.”

## Design decisions

- Issue a scoped bearer for each eligible harness on the existing MCP endpoints, per “Issue a scoped bearer on the existing endpoints” and [Assumption 1](#assumptions). Bind it to the server-owned launch record and revoke it when the launch is released. [MCP security guidance](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/docs/2026-07-28/tutorials/security/security_best_practices.mdx), [IETF access token scope](https://www.rfc-editor.org/rfc/rfc6749.html#section-3.3), [OWASP MCP security guidance](https://cheatsheetseries.owasp.org/cheatsheets/MCP_Security_Cheat_Sheet.html).
- Enforce file access policy on the host that owns the target and through later reads and saves. [MCP filesystem server](https://github.com/modelcontextprotocol/servers/blob/main/src/filesystem/README.md#confining-roots-to-the-command-line-directories), [OWASP path containment guidance](https://cheatsheetseries.owasp.org/cheatsheets/Path_Traversal_Prevention_Cheat_Sheet.html#validate-the-resolved-path), [Node.js filesystem API](https://nodejs.org/api/fs.html#fsrealpathpath-options-callback).
- Add an editor policy to the filesystem port's existing `read-file` and `write-file` operations, per “Add an editor policy to the existing file operations.” Enforce text classification, authorized paths, the editor size ceiling, and the chosen save precondition on the source host. Reuse the existing cache.
- Require an atomic create-if-absent precondition on the first save for a missing target, per “Add an atomic create-if-absent precondition.” Surface a conflict through the existing editor flow if the file exists when the write commits.
- Keep the remote filesystem port with the issuing harness and release its save routes when it closes, per “End write-back with the harness.” Keep the draft in the existing editor tab. Use the existing cache's remote identity and release behavior.
- Give the tools typed file arguments and return the shared opener's outcome in an MCP tool result. [MCP tools specification](https://modelcontextprotocol.io/specification/2026-07-28/server/tools#error-handling), [Cloudflare MCP guide](https://developers.cloudflare.com/agents/model-context-protocol/protocol/tools/#tool-results), [MCP filesystem implementation](https://github.com/modelcontextprotocol/servers/blob/main/src/filesystem/server.ts#L2815).
- Reuse the remote relay's call correlation to return the recorded outcome of a retransmitted call. [AWS Builders' Library](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/), [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests), [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2).

## Preserved behavior

1. Command-bar `open https://example.com` still selects the web opener. Its target must never be resolved as a file. Keep `sets web:true for an https URL target` in `src/commands/open.test.ts` passing.
2. Command-bar wildcard opens still await sorted matches one at a time. A later match must never open before the earlier opener completes. Keep `awaits async plugin openers in sorted order across a glob` in `src/open/file-manager.test.ts` passing.
3. Command-bar `edit` still opens a new buffer for a missing file. The MCP file policy must never cause the command bar to refuse that existing operation. Keep `opens the editor for a new file that does not exist on disk` in `src/open/file-manager.test.ts` passing.
4. Command-bar `edit` still forwards a text editor line suffix. Moving file dispatch behind a shared entry point must never drop the line. Keep `forwards a target line through to the opened editor view` in `src/open/file-manager.test.ts` passing.
5. Reopening a PDF still uses the same tab identity. A repeated open must never key the same file as a second tab. Keep `keys a reopen of the same path on that same path` in `src/plugins/pdf/activate.test.ts` passing.
6. The command-bar PDF opener still hands off to the OS default when no viewer is configured. It must never require a named viewer. Keep `uses the OS default when no application is configured` in `src/plugins/pdf/activate.test.ts` passing.
7. The remote file navigator still refuses external open without transferring the file or launching anything. Keep `refuses open external without reading or opening the remote file` in `src/file-navigator/remote/file-cache.test.ts` passing.
8. A failed remote editor save still leaves the dirty draft visible. It must never signal success or discard the draft. Keep `keeps the editor draft when remote write-back fails` in `src/file-navigator/remote/file-cache.test.ts` passing.
9. A refused remote write still leaves the cached copy unchanged. It must never update the cache before the remote host confirms the write. Keep `leaves the cached copy unchanged when the remote refuses the write` in `src/file-navigator/remote/file-cache.test.ts` passing.
10. Replay of an in-flight remote MCP question still attaches to the existing question. A resend must never create a second panel. Keep `attaches a re-sent call to the in-flight question instead of registering a second` in `src/remote/mcp-relay.test.ts` passing.
11. The existing MCP bearer check must still refuse missing or wrong credentials before dispatch. A request with either must never reach a tool handler. Keep `answers 401 for a missing or wrong bearer token (%s)` in `src/mcp/guard.test.ts` passing.
12. The browser must not replace an editor's dirty text after an external file change. Keep `does not reload a dirty buffer when mtimeMs changes, and prompts to overwrite on save` in `web/src/editor/EditorTab.test.tsx` passing.
13. The typed workspace write tool must continue to reject content above its 5 MiB limit. The editor ceiling must never raise that tool's limit. Keep `refuses invalid UTF-8 and an oversized buffer` in `src/file-navigator/filesystem-port-policy.test.ts` passing.

## Assumptions

1. `product/specs/mcp-server.md:7` describes “one server-wide token authenticates every harness.”
2. `product/specs/mcp-server.md:83` describes the remote endpoint advertising “every tool in the shared registry.”
3. `src/file-read/read.ts:30` defines `decodeText` with a fatal UTF-8 decoder and a NUL check.
4. `src/file-read/policy.ts:9` defines `FILE_POLICY_MAX_BYTES` as 5 MiB separately from `EDITOR_MAX_BYTES` in `src/openers/editor.ts:10`.
5. `src/remote/protocol.ts:287` defines `REMOTE_PROTOCOL_VERSION` as 50. The same file's handshake rejects a version mismatch at line 380.

## Existing functionality

1. `src/mcp/tools.ts:62` defines `TOOLS`. `src/mcp/dispatch.ts:8` defines the shared `createToolDispatch` lookup.
2. `src/commands/open.ts:50` defines the `open` command and delegates to `OpenFileManager.run`. `src/commands/edit.ts:10` defines the `edit` command and delegates to `OpenFileManager.editForCommand`.
3. `src/openers/editor.ts:10` defines `EDITOR_MAX_BYTES`, which `editorSizeRefusal` at line 23 uses to format oversized-file errors.
4. `src/file-navigator/remote/file-cache.ts:32` defines `materializeRemoteFile`, and `src/editor/save.ts:42` uses `saveRemote` for a remote file. Those functions establish the existing remote editor path and write-back behavior.
5. `src/remote/mcp-relay.ts:23` defines `createMcpRelay`, which receives tool calls and sends their results over the remote session.
6. `src/file-read/policy.ts:96` defines `createRequestedTargetCheck` for checking containment and secret policy. `src/file-write/target.ts:130` defines `resolveMutationTarget` for write-side policy.
7. `src/tab/open-editor-tab.ts:14` defines `openEditorTab`. It already focuses an existing editor and updates its line request. New tabs currently inherit the active tab's placement through `addEditorTab`.
8. `src/openers/editor.ts:31` defines `openInEditor`. Both tools can call this editor entry after validating the target.
9. `src/file-write/bounded-read.ts:5` defines `readBoundedRegularFile`. Reuse its file type and size checks for the editor policy, using the single authorized file handle for checks and reading.
10. `src/commands/mcp.ts:12` renders the advertised tool names from `TOOLS`.
11. `src/security.ts:5` defines `makeToken`, used by both MCP listeners. Reuse it and the existing `tokenMatches` check at line 48 for scoped bearers.
12. `src/atomic-write.ts:10` defines `replaceAtomically`, the editor's same-directory staging pattern. `src/file-write/target.ts:152` defines `createTargetParents`, which can prepare the destination on first save.
13. `web/src/editor/save-coordinator.ts:35` computes `expectedHash` for an ordinary save from a loaded buffer and omits it for explicit overwrite. `src/editor/save-conflict.ts:7` defines the `SAVE_CONFLICT_ERROR` the editor recognizes.
14. `src/file-navigator/remote/file-cache.ts:75` defines `forgetRemoteFilesOf` for retiring the write-back routes owned by a closed port.
15. `src/serve-static.ts:65` calls `serveOpenFile` for an authenticated, registered reference. Reuse this entry point and apply the editor's authorization policy where it opens the file.

## Implementation steps

Land these steps in order. Each checkpoint includes the tests for the behavior it introduces and passes its build command.

1. Set `EDITOR_MAX_BYTES` in `src/openers/editor.ts` to 16 MiB and update the exact boundary test. The same helper applies to the runscript editor limit via `src/plugins/runscript-topic-actions.ts`. Use the existing file-policy and bounded-read modules to validate the specific file handle and cap bytes read with the editor ceiling, then use the existing UTF-8/NUL decoder. Leave the ordinary workspace file tools on their separate ceiling from Assumption 4. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Add the MCP editor policy to `src/editor/save.ts` and the existing filesystem read/write descriptors in `src/remote/filesystem/operations.ts` and `src/remote/filesystem/write-file-operation.ts`. Store the authorized root and source identity on the server's editor tab and keep the remote port in its cache record. Use the existing `newFile` state and expected-hash signal to distinguish an ordinary first save from an explicit overwrite. Use `createTargetParents` and the existing same-directory staged write with an exclusive file publish for first create. Map a collision to `SAVE_CONFLICT_ERROR`. Use the existing content check for subsequent ordinary saves. Validate same-directory renames in `src/tab/rename-editor.ts` and `src/editor/remote-rename.ts`. For an unsaved target, retarget the pending save without requesting a remote rename. Update the cache path or bytes only after a successful mutation on the source host. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Prepare scoped credentials at the existing listener in `src/mcp/guard.ts` and `src/mcp/listener.ts` and harness wiring in `src/mcp/manager.ts`, `src/harness/tab-spawn.ts`, `src/remote/serve-mcp.ts`, and `src/remote/serve-processes.ts`. Use `makeToken`, the existing bearer check, and the existing `McpLaunch` values. Carry verified launch identity into execution. Revoke the credential and use `forgetRemoteFilesOf` to retire the launch's save routes at teardown. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. Define the two schemas with the installed Zod and register them in `src/mcp/tools.ts` when both endpoints can execute them. Use `createToolDispatch` and `createLocalExecutor` for local execution. Extend `src/remote/serve-mcp-executor.ts`, `src/remote/mcp-relay.ts`, and the `mcp-call` decoder in `src/remote/frame/decode.ts` to carry verified launch identity. Validate at both ends and reuse the relay's acknowledgement and reconciliation. Open the authorized file through `openInEditor` after validation and a final liveness and cancellation check. Pass the issuing harness's group to `openEditorTab`. Keep the registered source within the authorized root on each served read and serve the MCP editor's content as UTF-8 plain text. Use the canonical remote file and workspace identity to find an existing editor before materializing a new cache entry. Reuse the existing tab without replacing its cache bytes, draft, or write-back route. Finish the wire changes with one version bump beyond Assumption 5. Update `src/commands/mcp.test.ts` with the registry. Keep feature logic in sibling modules to meet the 200-line limit. Build and verify with `$janissary/scripts/run.mjs check-diff`.
5. Update `product/specs/mcp-server.md`, `product/specs/open.md`, `product/specs/editor-tab.md`, `product/specs/remote-server.md`, and `help/mcp.md` with the settled contract, editor ceiling, remote behavior, status tool list, and refusal wording. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Place a new tab in the issuing harness's group and focus the target, per “Use the issuing harness's group and focus the target.” Reopening an existing editor selects that editor. With `line` omitted, leave a reused editor's caret position alone. With `line` supplied, jump to it through the existing line request.
2. Use the layout and states of `web/src/editor/EditorTab.tsx`. The metadata row shows the name and size above the text buffer, which uses the editor's existing scroll behavior. Save is disabled while the buffer is loading or clean. Focus the ready buffer and use its existing accessible name, `Edit <name>`. An empty new-file editor starts clean and follows the existing name-field focus flow. On load failure, show `Failed to load <name>` in the metadata row. Closing and reopening retries the load. Follow the existing editor keyboard behavior in `help/keys.md`.
3. Use the existing `OverwriteConflictDialog` and wording `This file changed on disk. Overwrite it with your changes?`. `Overwrite` applies the draft and `Cancel` or Escape leaves it dirty, with focus returned to the buffer.

## Tests

- `src/openers/editor.test.ts` and `src/open/file-manager.test.ts`. Confirm a file above the old limit opens, exactly 16 MiB is accepted, and one byte over is refused before editor registration. Exercise the normal command path as well as the opener boundary. Cover Requirements 16 and 18.
- `src/mcp/handler.test.ts`, `src/mcp/manager-http.test.ts`, and a colocated file-tool test in `src/mcp/file-tools.test.ts`. Confirm both tool definitions, the literal-path argument, line validation, exact success result, and standard error result. Verify a missing or invalid token, disallowed Origin, shared bearer on a file tool, and a revoked scoped bearer cannot open tabs. Cover Requirements 1–9 and 19–21.
- `src/mcp/file-tools.test.ts` and `src/tab/manager.test.ts`. Cover root-relative and in-root absolute paths, same-named files in different workspaces, no cross-workspace access, an extensionless text file, an empty text file, invalid UTF-8, NUL, a directory, a secret, and containment refusal. Verify a harness in a background group opens its editor there, deduplicates an existing file, and applies the requested line without discarding a dirty draft. Cover Requirements 2–8, 23, and 24.
- `src/remote/mcp-relay.test.ts`, `src/remote/serve-file-navigator.test.ts`, and `src/remote/protocol.test.ts`. Verify the authenticated remote source and bounded full transfer at 16 MiB, source-side size refusal before any transfer, cache identity isolation, cancellation and launch closure before commit, and replay of a completed open without a second tab creation or focus change. Check the changed frame contract and existing question replay. Cover Requirements 1, 4, 5, 14, 16–18 and 21–23.
- `src/file-navigator/remote/file-cache.test.ts`, `src/editor/save.test.ts`, and `src/tab/rename-editor.test.ts`. Verify write-back to the original host, no file or folder creation until Save, atomic first-save conflict, refused retargeting to a protected path, and a closed harness or failed save leaving the draft and cache intact. Reopen the same file from another authorized harness and verify the existing tab is focused and its save route is still unavailable. Cover Requirements 10–15, 22, 24, and 25.
- `web/src/editor/EditorTab.test.tsx`. Verify buffer focus after load, controlled Save availability, and reuse of the existing first-save conflict and load-error UI. Cover Requirements 8, 10, 13, and 15 and the UI design.
- `src/open/route.test.ts` and `src/index.test.ts`. Verify that a registered MCP editor reference still requires the existing session token, serves UTF-8 plain text, and refuses a target that stops meeting the source policy. Cover Requirements 23 and 24.

## Out of scope

- MCP wildcard expansion. Each call handles one literal file path.
- Web pages, PDF and other binary formats, media viewers, and specialized image and SQL presentations.
- External file handoff from MCP.
- A new read-only preview or viewer for text files above the editor ceiling.
- Streaming remote file contents. The source-side 16 MiB ceiling bounds the existing full-file cache. A future increase beyond that model would need partial reads and a viewer that consumes them.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch project, launch one local and one remote harness with MCP. Give each workspace a `notes.txt` with different contents and at least three lines. From each, call `open` with `path` set to `notes.txt` and confirm the local editor shows that harness's file in its group. Call `edit` on the same file with `line` set to 3 and verify the same tab moves to line 3. Save an edit and check the contents on the originating host. Call `edit` on a missing `nested/new.txt`, confirm the folder and file are absent before Save, then type and save text and verify both now exist on the source host. Repeat with `nested/conflict.txt`, create the file independently before saving, and confirm Save prompts before replacement. Cancel and confirm the external contents and unsaved draft both remain. Open a 16 MiB remote text file successfully and verify that a 16 MiB plus one byte file gets the size error before any content transfer. Close the remote harness while its editor is dirty and verify that Save reports `The remote connection ended.` and retains the draft. Reopen that file from an authorized harness in the same remote workspace and verify the original editor is focused and its save route stays closed.
