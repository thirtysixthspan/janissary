# Honor cancellation while a media file is opening

**Complexity: 3/10** — ~20 added lines, 3 files, 5 requirements (p=4.76)

## Goal

A cancellation that arrives while a media file is opening over MCP is ignored today, so the tab still opens and focuses after the caller has cancelled and the call can be answered as a successful open. This fix honors the cancellation from the moment the media branch starts opening the file: a call cancelled before its tab opens stops and answers `File call cancelled.` with no tab created or focused, matching the editor route's promise that cancellation before the tab opens stops the call. This is the recorded entry in `product/backlog/pull-request.md` on pull request 2898, quoted in Requirements.

## Requirements

1. A cancellation that arrives while a media file is opening stops the call: the executor passes its `AbortSignal` to the media opener, and neither the executor nor the media opener answers the success confirmation for a call whose signal aborted during the open, from the recorded entry: "A cancellation that arrives while a media file is opening is ignored, so the tab still opens and focuses after the caller has cancelled."
2. A call cancelled before its media tab opens creates no tab and moves no focus, including a cancellation that arrives while the media plugin is still activating, from the recorded entry: "the new media branch awaits `openMediaFile` in `src/mcp/file/media.ts`, which awaits plugin activation and the opener through the host invoke path with no abort signal threaded through and no aborted check before dispatch or after the await."
3. A cancelled media call is answered `File call cancelled.` as an error and opens nothing, the same text the executor already returns for a call cancelled on entry and the remote branch returns after its async transfer, from the recorded entry: "the remote branch in the same executor does check `signal.aborted` after its async transfer, before opening" and "a cancelled call can be answered as a successful open."
4. A cancellation that arrives only after the media tab already opened leaves that tab in place; the fix must not close, unfocus, or otherwise undo a tab that opened before the cancellation.
5. A media open that was never cancelled still opens or focuses its tab in the calling harness's group with the exact confirmation, and a plugin failure still returns its failure text even when the calling tab is also gone, as today.

## Design decisions

- Thread the executor's existing `AbortSignal` through `openMediaFile` as an optional trailing parameter and into `runOpenerResult` as an optional trailing signal, so the three-argument callers and tests that pass no signal keep their behavior; the remote media subplan that will call `openMediaFile` after its copy can pass its signal the same way.
- Check the signal in the media opener before dispatch — on entry after the media classification and again inside its `runPluginOpener` before calling the host — setting the captured refusal to `File call cancelled.` so no opener runs for an already-cancelled call.
- Check the signal again in the plugin host after activation and before the opener is invoked, returning a rejected outcome for the cancelled call without invoking the opener, without noting a rejection in the originating tab, and without disabling the plugin; this is the check that stops a first media open, whose activation is the long await, from creating and focusing its tab moments after the cancellation.
- Map outcomes in the media opener so a captured refusal, a thrown error, and a failed plugin outcome keep their existing precedence, and an aborted signal then answers `File call cancelled.` ahead of a rejected outcome, preserving the existing rule that a failure text wins over a calling-tab-gone cancellation.
- Leave the executor's entry check and the editor and remote routes unchanged; only the local media branch gains the threaded signal, because its async activation window is the new one the recorded entry names.

## Preserved behavior

1. A never-cancelled local media open still opens its tab in the calling harness's group with focus and the exact confirmation; the regression that must never occur is a cancellation guard that refuses or unfocuses a normal open. Representative existing test: 'opens a local photo.png in its image tab in the calling harness group with focus' in `src/mcp/file/tools.test.ts`.
2. A failed plugin outcome still returns the standard plugin failure text and disables the plugin through the host's ordinary path, even when the calling tab is gone; the regression that must never occur is a cancelled-looking answer replacing a real failure, or a cancellation disabling a healthy plugin. Representative existing tests: 'keeps the failure text when the calling tab is also gone after a failed outcome' in `src/mcp/file/media.test.ts` and 'returns the opener failure and disables the plugin' in `src/plugins/host/index.test.ts`.
3. A rejected plugin outcome still returns its reason verbatim, notes it in the originating tab, and leaves the plugin enabled when the call was not cancelled; the regression that must never occur is the new host cancellation check swallowing an ordinary rejection. Representative existing tests: 'returns a rejected outcome reason verbatim' in `src/mcp/file/media.test.ts` and 'returns the opener rejection reason while leaving the plugin enabled and noting it in the originating tab' in `src/plugins/host/index.test.ts`.
4. A calling tab that closes during a successful media open still answers `File call cancelled.` and claims no tab; the regression that must never occur is the signal checks displacing the existing calling-tab check. Representative existing test: 'answers File call cancelled when the calling tab is gone after a successful outcome' in `src/mcp/file/media.test.ts`.
5. The editor route for text files and the remote route are unchanged, including the remote branch's after-transfer signal check; the regression that must never occur is the media signal threading leaking into a route that was already honoring cancellation. Representative existing tests: 'opens a local editor in the calling harness group for a background harness' in `src/mcp/file/tools.test.ts` and 'reads a remote harness file through the port and saves edits back to the source host' in `src/remote/mcp-relay.test.ts`.

## Assumptions

1. `src/mcp/file/executor.ts:103` — `if (signal.aborted) return { text: FILE_CANCELLED, isError: true };` is the executor's only signal check today, and it runs before the media branch at `src/mcp/file/executor.ts:115` — `if (toolName === OPEN_TOOL && isMediaFile(authorized.path)) {`.
2. `src/mcp/file/media.ts:26` — `export async function openMediaFile(` declares the opener with no signal parameter, and its `runPluginOpener` at `src/mcp/file/media.ts:51` — `runPluginOpener: async (pluginId, presentation, openerFile) => {` awaits the host opener with no aborted check before it.
3. `src/mcp/file/media.ts:64` — `await managers.openFile.openResolved(label, file, context, { refuseMissing: true });` is the await after which the outcome mapping at `src/mcp/file/media.ts:71` — `if (refusal.text !== undefined) return refusal.text;` runs with no signal check, and its only cancellation is the calling-tab check at `src/mcp/file/media.ts:75` — `if (outcome?.status === 'ok' && managers.tab.byLabel(label) === undefined) return FILE_CANCELLED;`.
4. `src/plugins/host/index.ts:163` — `const activation = await this.ensureActive(record, origin);` is the activation await inside `runGuarded`, immediately followed by the opener invocation at `src/plugins/host/index.ts:165` — `const outcome = await this.invoke(record, activation, origin,`, so a check between them is the last point before the opener can create its tab.
5. `src/plugins/context.ts:145` — `if (!isEnabled()) return;` guards `openOrFocusTab`, and the host's `isEnabled` at `src/plugins/host/index.ts:181` — `() => record.state === 'active' && !this.disposed,`, is the existing mechanism that already revokes tab-opening capabilities after a handler timeout and after disposal.
6. `product/specs/mcp-server.md:45` — `Cancellation before the tab opens stops the call, and cancellation afterwards leaves the tab in place.` is the settled spec promise for the `open` and `edit` tools that the media route must now honor during its async open.

## Existing functionality

1. The executor's entry cancellation and its `FILE_CANCELLED` text at `src/mcp/file/executor.ts:17` — `export const FILE_CANCELLED = 'File call cancelled.';`, reused unchanged as the answer for a media call cancelled during its open.
2. The media opener's outcome mapping and calling-tab check at `src/mcp/file/media.ts:71`, extended with the signal check in the same order so failure precedence is preserved.
3. The host's guarded opener call `runOpenerResult` at `src/plugins/host/index.ts:78` — `runOpenerResult(`, split from `runOpener` so it returns outcomes, extended with the optional signal and the after-activation check inside `runGuarded`.
4. The remote branch's after-transfer check pattern at `src/mcp/file/executor.ts:83` — `if (signal.aborted) { refusal.text = FILE_CANCELLED; return; }`, mirrored by the media opener's before-dispatch refusal.
5. The deferred-loader activation pattern in `src/plugins/host/index.test.ts:501` — `const deferred = Promise.withResolvers<{ activate(): TabPluginActivation }>();`, reused to hold activation open while a test aborts the signal.

## Implementation steps

1. In `src/mcp/file/media.ts`, add the optional trailing `signal` parameter to `openMediaFile`; after the media declaration fallthrough, return `FILE_CANCELLED` when it is aborted; inside `runPluginOpener`, when it is aborted, capture `FILE_CANCELLED` as the refusal and return without calling the host opener, and otherwise pass the signal to `runOpenerResult`; after the `openResolved` await, keep the refusal, thrown, and failed precedence, then answer `FILE_CANCELLED` when the signal aborted ahead of the rejected mapping, leaving the calling-tab check for the successful outcome unchanged; extract that outcome mapping into its own helper in the same module when the added checks push `openMediaFile` over the cognitive-complexity limit. In `src/mcp/file/executor.ts`, pass the executor's `signal` into the media branch's `openMediaFile` call and change nothing else there. Build and check with `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet`, fixing any failure before the next step.
2. In `src/plugins/host/index.ts`, add the optional trailing signal to `runOpenerResult` and thread it through `runGuarded`; in `runGuarded`, return a rejected outcome for the cancelled call when the signal is aborted after activation and before the opener invoke, without invoking the opener, noting a rejection, or disabling the plugin, and leave every other outcome path unchanged; extract the host's activation methods into `src/plugins/host/activation.ts` behind the same port shape its sibling channel module uses when the added lines push the host file over the 200-line limit. Build and check with `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet`, fixing any failure before the next step.
3. In `product/specs/mcp-server.md`, state in `The open and edit tools` section that a cancellation arriving while a media file is still opening stops the call with no tab opened, as the existing cancellation sentence already promises for the tools generally. Build and check with `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet`.

## UI design

1. Tabs and focus on cancellation: a media call cancelled before its tab opens creates no tab, moves no focus, and leaves the calling harness's group and the active tab exactly as they were; a tab that already opened before the cancellation stays in place and focused as it is today. No layout, control, key binding, or accessible name changes.

## Tests

- `src/mcp/file/media.test.ts`: an already-aborted signal passed to `openMediaFile` for an existing image resolves `File call cancelled.` with the plugin opener never called and no plugin or editor tab (requirements 1, 2 and 3); a signal aborted while a stubbed successful opener outcome is in flight resolves `File call cancelled.` and opens no tab, where the pre-fix code resolved `undefined` success (requirements 1 and 3); the existing failed-outcome and calling-tab-gone cases keep their exact texts (requirement 5).
- `src/mcp/file/tools.test.ts`: through the executor, a signal aborted while a stubbed opener outcome is in flight answers `{ text: 'File call cancelled.', isError: true }` through the public `open` tool path with no image tab and focus unmoved, where the pre-fix code answered the success confirmation (requirements 1, 2 and 3); the existing never-cancelled media cases keep passing (requirement 5).
- `src/plugins/host/index.test.ts`: with plugin activation held open on a deferred loader, aborting the signal passed to `runOpenerResult` before the loader resolves means the opener is never invoked, no plugin tab is opened through its capabilities, the plugin stays active and enabled, and nothing is noted in the originating tab, where the pre-fix host invoked the opener and opened its tab after the abort (requirement 2); an already-aborted signal likewise never invokes the opener (requirement 2).
- Preserved behavior is pinned by the existing tests named under Preserved behavior, which keep passing unchanged.

## Out of scope

- The remote media route and its copy cancellation; those land in the ready subplans `open-media-tabs-over-mcp-8-copy-remote-media-to-cache.md` and `open-media-tabs-over-mcp-9-open-remote-media-over-mcp.md`, which can pass their signal to `openMediaFile` when they wire it.
- Cancelling a typed `open` command-bar call or any other `runOpener` caller; only the MCP media route passes a signal.
- Closing or unfocusing a media tab that opened before the cancellation arrived.
- Any change to the editor route, the remote text route, the tool description, or the MCP instructions wording.
- User and developer documentation under `documentation/`; see the work task's documentation scope.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet`. Then confirm the new cancellation cases pass with the fix and fail without it: temporarily remove the media opener's after-await signal check and rerun the media and executor cancellation cases through the diff check — the stubbed-opener case must fail by resolving the success result instead of `File call cancelled.` — and temporarily remove the host's after-activation check and rerun the host cancellation case — it must fail by invoking the opener and opening its tab after the abort; restore both files exactly and rerun the diff check to green. As the concrete manual check, drive the scratch instance's MCP `open` on a local image whose tab is not yet open while cancelling the call during the first open and confirm no image tab appears and focus stays on the harness; a tab appearing or focusing after the cancel is a failure.
