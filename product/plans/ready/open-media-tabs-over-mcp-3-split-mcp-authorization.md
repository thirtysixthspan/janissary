# Split MCP file authorization from the text check and return opener outcomes

**Complexity: 4/10** — ~35 added lines, 2 files, 5 requirements (p=5.23)

Source plan: `./product/plans/complete/open-media-tabs-over-mcp.md`. This subplan depends on no earlier subplan. It lands third in the order and changes no observable MCP behavior.

## Goal

The authorization half of local file resolution becomes its own exported function that a later media route can call without classifying the file as text, and the plugin host can return an opener's outcome to its caller the way it already returns a command's outcome. Both are pure plumbing for `open-media-tabs-over-mcp-4-decide-local-media-openings.md`. The MCP executor keeps calling `resolveFileTarget` exactly as today in this subplan; no MCP code calls either new function yet.

## Requirements

1. `authorizeFileTarget(root, requested)` returns `{ ok: true, path }` with the canonical path for an in-root target, including a link that resolves inside the root, or `{ ok: false, reason }` for a target that escapes the root (including through a link that resolves outside it), is a secret path, or is protected. It never reads the file body and never creates the file.
2. A missing target under an existing in-root root still authorizes to its canonical path, built from the nearest existing ancestor, so a caller can decide what a missing file means instead of the text check deciding it. A missing root itself is not an authorized missing target: it is still refused with `Outside the workspace`, exactly as today.
3. `resolveFileTarget` calls `authorizeFileTarget` and then applies the text classification exactly as today: an existing text file returns `{ ok: true, path, newFile: false }`, a missing in-root target returns `{ ok: true, path, newFile: true }` without being created, and a non-text file or directory is refused with the same reason as today. Every refusal reason is unchanged.
4. `runOpenerResult` in the plugin host takes the same arguments as `runOpener` and returns `Promise<PluginCallOutcome<void>>`, resolving with the opener's outcome the way `runCommandResult` resolves with a command's: `{ status: 'ok', value: undefined }` on success, `{ status: 'rejected', reason }` when the opener rejects the request (the plugin stays enabled and the reason is noted in the originating tab, as today), and `{ status: 'failed', error }` when the opener throws, times out, or fails to activate (the plugin is disabled, as today). The returned promise rejects only for an undeclared plugin id, exactly as `runOpener` rejects for one today; a rejected request is a resolved outcome, not a promise rejection. `runOpener` keeps its signature and behavior, delegating and dropping the outcome.
5. The MCP `open` and `edit` tools behave exactly as today after this split, locally and remotely. The executor and the remote target resolution are untouched, so this subplan opens nothing new.

## Design decisions

- Move the authorization half of `resolveFileTarget` in `src/mcp/file/target.ts` (today at `src/mcp/file/target.ts:77`, `export function resolveFileTarget`) into an exported `authorizeFileTarget` beside it, with an exported result type `FileTargetAuthorization` shaped `{ ok: true, path } | { ok: false, reason }` like `FileTargetResult` at `src/mcp/file/target.ts:11` but with no `newFile` flag. Move the checks verbatim, in the same order and with the same arguments: `requestedRelative` on the passed root, then `createRequestedTargetCheck(root)` (the passed root, not the canonical root; the policy check canonicalizes it internally at `src/file/read/policy.ts:95`) or `checkProtectedPath(relative)`, then `canonicalTarget` and `checkRealTarget(realRoot, realTarget)` or `checkProtectedPath` on the canonical relative path. Keep the missing-root handling as today: an `ENOENT` or `ENOTDIR` error canonicalizing the root is the `Outside the workspace` refusal, any other error still throws, and an uncanonicalizable target still refuses as outside. Do not simplify the duplicate root canonicalization the current code performs.
- `resolveFileTarget` then does only what the last line does today at `src/mcp/file/target.ts:93`, `classifyTextFile(realTarget)`: on an authorized path, an existing file goes to `classifyTextFile` and a missing one returns the new-file result, unchanged. `classifyTextFileAsync` and its caller in `src/open/route.ts:49` are untouched.
- Split `runOpener` in `src/plugins/host/index.ts` into `runOpener` and `runOpenerResult` mirroring `runCommand` and `runCommandResult` in the same file (`src/plugins/host/index.ts:81`, `async runCommand(`), so `runOpener` is the one-line await-and-drop delegate and `runOpenerResult` carries today's body (the `runGuarded` call with `openerPresentation` at `src/plugins/host/index.ts:77`). `PluginCallOutcome` is already imported in that file, so no new import is needed for the type. Existing production callers of `runOpener` are unchanged: `runPluginOpener` in `src/open/file-manager.ts:167`, `src/play/run.ts:37`, `src/controller/recording.ts:21` and `src/file/navigator/serve-directory.ts:62`.
- That host file has 196 code lines (see Assumption 6), 4 under the 200-line limit. Write the split in the `runCommand`/`runCommandResult` style and recount code lines afterwards; if the written form would pass 200, extract `requestPort()` at `src/plugins/host/index.ts:118` into a new `src/plugins/host/request-port.ts` in the same change, built as a callback port like `subscribeHostChannels` at `src/plugins/host/channels.ts:22`, and call it back from `requestPort()`. Compacting code, removing comments, or deleting spacing to fit is not an acceptable remedy in either case.
- Do not change the remote target resolution in `src/mcp/file/target.ts` (`resolveRemoteFileTarget` at `src/mcp/file/target.ts:30`) or the remote branch of the executor. The remote root does not exist on this machine, so that resolver is lexical only and returns a far-side relative path (see the comment at `src/mcp/file/target.ts:27`); it cannot share the local canonicalizing authorization.

## Preserved behavior

1. A path outside the harness's root is still refused and never read. It must never be authorized or read through the new function. Pinned by `refuses an absolute target that escapes the root` in `src/mcp/file/tools.test.ts`.
2. A secret path is still refused and never read. It must never be authorized or read through the new function. Pinned by `refuses a secret path` in `src/mcp/file/tools.test.ts`.

## Assumptions

1. Local resolution ends in the text check, at `src/mcp/file/target.ts:93`, `classifyTextFile(realTarget)`.
2. The host drops a plugin opener's outcome today, at `src/plugins/host/index.ts:74`, `async runOpener(`.
3. A plugin call that returns its outcome already exists for commands, at `src/plugins/host/index.ts:83`, `runCommandResult`.
4. The local authorization refuses every path with a `.janissary` or `.git` segment, from the set at `src/file/read/policy.ts:14`, `new Set(['.janissary', '.git'])`, applied by `checkProtectedPath` at `src/file/read/policy.ts:110`.
5. A plugin request rejection is a resolved outcome, not a promise rejection, at `src/plugins/invoke.ts:79`, `if (error instanceof TabPluginRejection) return { status: 'rejected', reason: error.message }`; a handler failure likewise resolves as `{ status: 'failed', error }` at `src/plugins/invoke.ts:80`.
6. The host file is 4 code lines under the limit: 223 lines in `src/plugins/host/index.ts` minus 25 blank and 2 comment lines is 196 code lines, against `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]` at `eslint.config.mjs:64`.

## Existing functionality

1. The lexical outside-root check in `requestedRelative` at `src/mcp/file/target.ts:41`, `function requestedRelative(root: string, requested: string)`, called first by `resolveFileTarget` today.
2. Nearest-ancestor canonicalization for missing targets in `canonicalTarget` at `src/mcp/file/target.ts:66`, `function canonicalTarget(location: string)`.
3. The requested-target check, which also catches a missing leaf under an escaping link, in `createRequestedTargetCheck` at `src/file/read/policy.ts:95`, `export function createRequestedTargetCheck(root: string)`.
4. The canonical containment, secret and home-secret check in `checkRealTarget` at `src/file/read/policy.ts:74`, `export function checkRealTarget(realRoot: string, realTarget: string)`.
5. The protected-segment check in `checkProtectedPath` at `src/file/read/policy.ts:110`, `export function checkProtectedPath(relative: string)`.
6. The guarded call that applies today's side effects (disable on failure, note a rejection in the originating tab) in `runGuarded` at `src/plugins/host/index.ts:150`, `private async runGuarded(`, which both `runOpener` and `runCommandResult` already go through.
7. The outcome type both splits return, `PluginCallOutcome` at `src/plugins/invoke.ts:17`, `export type PluginCallOutcome<Result> =`.
8. The `runCommand` and `runCommandResult` split in `src/plugins/host/index.ts:81`, which the opener split mirrors.

## Implementation steps

The two steps are independent and each leaves the tree green; either order is fine.

1. In `src/mcp/file/target.ts`, move the authorization half of `resolveFileTarget` into `authorizeFileTarget` as decided above, and make `resolveFileTarget` call it before the existing text classification, with no result change for any current caller. Build and check with `$janissary/scripts/run.mjs check-diff`.
2. In `src/plugins/host/index.ts`, split `runOpener` into `runOpener` and `runOpenerResult` mirroring `runCommandResult`, recount the file's code lines afterwards, and if it would pass the 200-line limit extract `requestPort()` into `src/plugins/host/request-port.ts` first as decided above. Build and check with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/mcp/file/target.test.ts`: `authorizeFileTarget` on an in-root file, an in-root link (returns the canonical target), an absolute path escaping the root, a link resolving outside the root, a secret path, a protected path, a missing target under an existing root (authorizes, creates nothing, reads no body), a missing root (refused `Outside the workspace`), and a non-text file in-root (authorizes its path and reads no body) — requirements 1 and 2.
- `src/mcp/file/target.test.ts` and `src/mcp/file/tools.test.ts`: `resolveFileTarget` unchanged for a text file, a missing file (`newFile: true`, still not created), a non-text file and a directory (both still refused as today), with the secret and protected refusals carrying the same reasons — requirement 3.
- `src/plugins/host/index.test.ts`: `runOpenerResult` resolves `{ status: 'ok', value: undefined }` for a working opener; resolves `{ status: 'rejected', reason }` when the opener rejects the request through its capabilities, leaving the plugin active and noting the reason in the originating tab; resolves `{ status: 'failed', error }` when the opener throws, disabling the plugin, and likewise for an already-disabled plugin; and rejects its promise only for an undeclared plugin id, as `runOpener` does today. `runOpener` keeps dropping the outcome, so its existing tests pass unchanged — requirement 4.
- `src/mcp/file/tools.test.ts`: the existing refusal and secret cases keep passing unchanged — requirement 5, preserved behavior 1 and 2. The existing local-editor case `opens a local editor in the calling harness group for a background harness` also keeps passing unchanged as a regression scenario for requirements 3 and 5 (`resolveFileTarget` unchanged), without preserved ownership in this subplan — that ownership is preserved behavior 1 in `open-media-tabs-over-mcp-5-wire-local-media-opening.md`.

## Out of scope

- Opening a media file, deciding whether a path is media, and writing any media refusal. Those are `open-media-tabs-over-mcp-4-decide-local-media-openings.md`.
- Using either new function from MCP code. The media module's use of `runOpenerResult` is `open-media-tabs-over-mcp-4-decide-local-media-openings.md`; the executor's use of `authorizeFileTarget` is `open-media-tabs-over-mcp-5-wire-local-media-opening.md`.
- Changing the remote file tools, the remote target resolution, or any MCP tool description or instruction.
- Changing which opener the host picks, or any plugin manifest.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then read `src/mcp/file/target.ts` and `src/plugins/host/index.ts` and confirm by reading that `resolveFileTarget` still classifies text and reports missing files exactly as before, `authorizeFileTarget` reads no file body, `runOpener` still exists for its current callers and drops the outcome while `runOpenerResult` resolves rejected and failed outcomes instead of rejecting, the host file is at or under 200 code lines with any extraction being the named `requestPort()` move rather than compaction, and the remote resolver is unchanged. Any changed `open` or `edit` answer is a failure.
