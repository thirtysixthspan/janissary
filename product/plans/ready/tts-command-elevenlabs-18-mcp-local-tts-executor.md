# Add the local-endpoint executor for the `tts` MCP tool

**Complexity: 3/10** — one new ~50-line module, 0 edited files, 6 requirements, 15 test scenarios (p=4.86, just under the 4 threshold)

## Goal

The `tts` MCP tool answers on the local endpoint against the calling harness's workspace root, the root the `open` and `edit` tools use, or on the remote host when the caller's tab is remote, and is tied to the request signal. Every failure is an error result, and no call ever plays audio. This subplan adds that executor as a tested module; the next subplan registers the tool on both endpoints and adds the far-side executor, so the tool is advertised only once both sides can answer it.

This is subplan 18 of 19 decomposed from `product/plans/complete/tts-command-with-elevenlabs-provider.md`. It depends on `tts-command-elevenlabs-7-command-parser.md` (`TtsCommand` in `src/tts/command.ts`), `tts-command-elevenlabs-9-core-run.md` (`runTts` and `TtsOutcome` in `src/tts/run.ts`), `tts-command-elevenlabs-11-remote-tts-operation.md` (`pathFree().speak` resolving `TtsSpeakResult`, `{ text, ok }`, in `src/file-navigator/remote/port-path-free.ts`), and `tts-command-elevenlabs-12-tab-tts-service.md` (the `subject` parameter of `reportProviderDisabled`, passed `'TTS'`). All four must have landed before this subplan's commit.

## Requirements

1. A call without a caller identity (the server-wide bearer) is refused with `Unauthorized` and `isError: true`, before the signal is checked and before anything runs. (Source requirement 46: "A call without a caller identity (the server-wide bearer) is refused with `Unauthorized`.")
2. A local caller's `path`, `output`, and default output resolve against the calling harness's workspace root, the root the `open` and `edit` tools use: the caller tab's workspace directory, or the launch directory when the tab has none or the identity names no open tab. (Source requirement 46.)
3. A caller whose tab is remote has the call run on that tab's remote host through the path-free `speak` request, as a typed line in a remote tab does, and never falls back to the local machine; a remote tab with no live connection or an unprepared workspace answers `Remote connection unavailable.`, and a dropped or silent connection answers the port's `The remote connection ended.` or `The remote machine did not answer in time.`. (Source requirement 46, "as requirement 36 states for a typed line"; source requirements 36 and 37.)
4. The result text is the typed command's line, and every failure or refusal — a resolution or output line, a provider failure, a remote failure line (`ok: false`), a remote rejection, `Remote connection unavailable.` — is returned with `isError: true`; only a `Wrote …` success (`kind: 'ok'` locally, `ok: true` remotely) is `isError: false`. (Source requirement 48, local half: "every failure or refusal is returned with `isError: true`.")
5. A call that runs in the process that received it is tied to the request signal: an abort before the attempt returns `TTS call cancelled.` with `isError: true` without calling `runTts` or `speak`, and an abort during the attempt (a `runTts` rejection while the signal is aborted) returns the same result, tries no further provider, and writes no file. A forwarded remote call passes no signal and is answered with the remote line. (Source requirement 49; mirror of `src/mcp/web-executor.ts` `WEB_CANCELLED`.)
6. A local provider disable posts `TTS provider "<name>" disabled: <reason>.`, attributed to the calling harness's tab (the identity's `sourceId`). (Source requirement 29, local MCP half.)

## Design decisions

- A new `src/mcp/tts-executor.ts` exports `TTS_CANCELLED = 'TTS call cancelled.'` and `createTtsExecutor(managers: Managers): TypedToolExecutor<TtsCommand>`. `tts-command-elevenlabs-19-mcp-tts-registration.md` imports both names from this path and adds `createFarSideTtsExecutor` to the module, so neither name nor path changes. See [Assumption 5](#assumptions).
- The executor's steps, in this order: (1) `identity === undefined` → `{ text: FILE_UNAUTHORIZED, isError: true }`, importing `FILE_UNAUTHORIZED` from `./file-executor.js` rather than repeating the string, as `createFileExecutor` does first; (2) `signal.aborted` → `{ text: TTS_CANCELLED, isError: true }`; (3) `tab = managers.tab.byLabel(identity.sourceId)`; (4) when `tab?.remote` is set, the remote branch below; (5) otherwise `root = harnessFileRoot({ workspaceDir: tab?.workspaceDir }, managers.tab.launchDir)` and the local branch below. See [Assumption 1](#assumptions) and [Assumption 2](#assumptions).
- The remote test is `tab?.remote` alone, the test the typed path uses through `localReadRoot`, not the file tools' `tab?.remote && !tab.workspaceDir && managers.remote.entryOf(tab.label)`. The file tools' `entryOf` clause lets a remote tab whose entry is gone fall through to the local launch directory, which source requirement 36's "never falls back to the local machine" forbids; with `tab?.remote` alone such a tab reaches `withRemoteTabPort`, which answers `Remote connection unavailable.`. The `!tab.workspaceDir` clause is dropped because a remote tab never carries a workspace directory. See [Assumption 3](#assumptions) and [Assumption 4](#assumptions).
- The remote branch uses `withRemoteTabPort(managers, tab.label, 'tts', …)` and calls `port.pathFree().speak(command)`, as `runTtsInTab` does through the shared `routeProviderCommandInTab` in `src/web/tab-route.ts`. It does not use `remoteFileToolPort` from `src/mcp/remote-file-port.ts`: that helper keeps a cached `mcp-<label>` navigator session with an explicit root and a cache owner for path-bearing editor reads and saves, while `speak` names no paths and the far side resolves them against the session's root. A session opened without a root serves the entry workspace, so a projected child's tab resolves against the caller's workspace the entry serves, not its run clone; this is the same deliberate ceiling the source plan records for the far-side executor, and the file tools' `CHILD_WORKSPACE_UNAVAILABLE` refusal is not reproduced. See [Assumption 6](#assumptions) and [Assumption 7](#assumptions).
- `withRemoteTabPort` resolves a string, so the remote branch keeps an `ok` local initialized to `false`; inside the callback it awaits `speak`, sets `ok` from the result, and returns its `text`, and it catches a `speak` rejection inside the callback and returns `errorText(error)` with `ok` still `false`, as `routeProviderCommandInTab` does. After `withRemoteTabPort` resolves, the tool result is `{ text, isError: !ok }`, so `Remote connection unavailable.` (returned without running the callback) is an error with no extra comparison. The remote branch checks the signal only in step (2), because a forwarded request carries no signal and cancelling it is out of scope in `tts-command-elevenlabs-11-remote-tts-operation.md`. See [Assumption 6](#assumptions).
- The local branch awaits `runTts(root, command, { tokens: getProjectTokens(), fetch: globalThis.fetch, signal, reportDisabled: reportProviderDisabled(managers, identity.sourceId, 'TTS') })` and answers `{ text: outcome.text, isError: outcome.kind === 'failure' }`. A rejection while `signal.aborted` is true maps to `TTS_CANCELLED` with `isError: true`; any other rejection is rethrown, as `createWebExecutor` does, so the MCP handler reports it. `runTts` reads `tts file` text itself, so the executor never reads a file. See [Assumption 8](#assumptions) and [Assumption 9](#assumptions).
- The executor does not call `runTtsInTab`: that service takes a typed line to parse and owns the `--play` refusals and playback, while the MCP tool already holds a validated `TtsCommand` with `play: false` and never plays. The module imports nothing from `src/play/`.
- The module is not yet passed to `createToolDispatch`; `tts-command-elevenlabs-19-mcp-tts-registration.md` registers it. It stays well under the 200-line limit (about 50 code lines) and uses `.js` relative imports: `../managers.js`, `./tools.js`, `./file-executor.js`, `./file-target.js`, `../file-read/remote-tab-port.js`, `../tts/run.js`, `../tts/command.js`, `../project/tokens.js`, `../web/disabled-notice.js`, and `../error-text.js`.

## Preserved behavior

None found. This subplan adds a new module and registers nothing, so no MCP behavior changes.

## Assumptions

1. The file tools refuse a missing identity first with `FILE_UNAUTHORIZED`: `src/mcp/file-executor.ts:15` `export const FILE_UNAUTHORIZED = 'Unauthorized';`, `src/mcp/file-executor.ts:101` `if (identity === undefined) return { text: FILE_UNAUTHORIZED, isError: true };`.
2. The file tools resolve a local caller's root from its tab's workspace directory or the launch directory: `src/mcp/file-executor.ts:111` `const root = harnessFileRoot({ workspaceDir: tab?.workspaceDir }, managers.tab.launchDir);`, with `src/mcp/file-target.ts:18` `export function harnessFileRoot(launch: HarnessLaunch, projectDir: string): string {`.
3. The file tools take their remote branch only for a remote tab with no workspace directory and a live entry, and otherwise fall through to the local root: `src/mcp/file-executor.ts:105` `if (tab?.remote && !tab.workspaceDir && managers.remote.entryOf(tab.label)) {`.
4. A typed line treats every remote tab as remote, and a remote tab never carries a workspace directory: `src/file-read/tab-read.ts:10` `if (tab?.remote) return undefined;`, `src/tab/types.ts:423` `removed by the remote server, so \`workspaceDir\` deliberately stays undefined`.
5. The typed executor type receives validated arguments, the signal, and an optional caller identity: `src/mcp/tools.ts:36` `export type TypedToolExecutor<A> = (`, with `src/mcp/tools.ts:27` `export type ToolIdentity = { sourceId: string; incarnation?: string };`.
6. `withRemoteTabPort` answers `Remote connection unavailable.` without running its callback when the channel, readiness, or workspace is missing, and disposes the port after the callback: `src/file-read/remote-tab-port.ts:28` `if (!opened) return REMOTE_UNAVAILABLE;`, `src/file-read/remote-tab-port.ts:32` `opened.port.dispose();`.
7. A far-side session opened without a root serves the entry workspace: `src/remote/serve-file-navigator.ts:45` `root: requestedRoot === undefined ? this.root : path.resolve(requestedRoot),`.
8. The web executor returns its cancelled line before the call and after a rejection with an aborted signal, and rethrows other rejections: `src/mcp/web-executor.ts:24` `if (signal.aborted) return { text: WEB_CANCELLED, isError: true };`, `src/mcp/web-executor.ts:46` `if (signal.aborted) return { text: WEB_CANCELLED, isError: true };`.
9. The disabled-provider notice posts to the label it is given: `src/web/disabled-notice.ts:4` `export function reportProviderDisabled(managers: Managers, label: string)` (gains `subject = 'Web'` in `tts-command-elevenlabs-12-tab-tts-service.md`).

## Existing functionality

1. The `web` MCP executor, the model for cancellation and outcome mapping: `src/mcp/web-executor.ts:20` `export function createWebExecutor`.
2. The identity check and root resolution of the file tools: `src/mcp/file-executor.ts:99` `export function createFileExecutor`, `src/mcp/file-target.ts:18` `harnessFileRoot`.
3. Remote routing of a typed line, the model for the remote branch including the `errorText` catch: `src/web/tab-route.ts:36` `return withRemoteTabPort(managers, label, route.remoteOperation, async (port) => {`.
4. The project tokens: `src/project/tokens.ts:134` `export function getProjectTokens(): ProjectTokens {`.
5. Rejection text: `src/error-text.ts:1` `export function errorText(error: unknown): string {`.

## Implementation steps

1. **Executor.** Add `src/mcp/tts-executor.ts` and `src/mcp/tts-executor.test.ts` as described in Design decisions. Nothing else changes, so the commit compiles on its own once subplans 7, 9, 11, and 12 have landed. Build: `$janissary/scripts/run.mjs check-diff`, which must pass on this commit.

Example results (from tests):

```
local caller, workspace /home/me/clone, { kind: 'text', text: 'Hello', provider: 'auto', play: false }
  → { text: 'Wrote /home/me/clone/.janissary/tts/tts-20261221-143005.wav (0.72 s).', isError: false }
no identity                 → { text: 'Unauthorized', isError: true }
aborted signal              → { text: 'TTS call cancelled.', isError: true }
remote caller, no channel   → { text: 'Remote connection unavailable.', isError: true }
remote caller, link dropped → { text: 'The remote connection ended.', isError: true }
```

## Tests

- `src/mcp/tts-executor.test.ts`, mocking `../tts/run.js` (`runTts`), `../file-read/remote-tab-port.js` (`withRemoteTabPort`, the way `src/web/search/tab-search.test.ts` "searches on the remote machine for a remote tab" mocks it), `../notifications/index.js` (`notify`), and `../project/tokens.js` (`getProjectTokens`), with a fake `managers` whose `tab.byLabel` and `tab.launchDir` are set per test:
  - no identity gives `Unauthorized` with `isError: true`, even with an aborted signal, and calls neither `runTts` nor `withRemoteTabPort` (requirement 1);
  - a caller tab with a workspace directory runs `runTts` with that root, the command unchanged, the project tokens, `globalThis.fetch`, and the request signal; a caller tab without one, and an identity naming no open tab, use the launch directory (requirement 2);
  - a remote caller tab is forwarded through `withRemoteTabPort(managers, label, 'tts', …)` and `speak(command)`, `runTts` is not called, an `ok: true` answer is `isError: false` and an `ok: false` answer is `isError: true` with its text unchanged; a remote tab whose `entryOf` is undefined is still forwarded, never run locally (requirements 3, 4);
  - a rejected `speak` gives its message as an error; an unavailable remote (`withRemoteTabPort` resolving `Remote connection unavailable.` without running the callback) gives that line as an error (requirements 3, 4);
  - a `failure` outcome is `isError: true` with its text, an `ok` outcome is `isError: false` (requirement 4);
  - an aborted signal before the call gives `TTS call cancelled.` and calls neither `runTts` nor `speak`; a `runTts` rejection after the signal aborts gives `TTS call cancelled.`; a rejection with the signal not aborted is rethrown (requirement 5);
  - the `reportDisabled` handed to `runTts`, when called, posts `TTS provider "<name>" disabled: <reason>.` as a `plugin-failure` notification for the identity's `sourceId` (requirement 6).

## Out of scope

- Registering the tool, the dispatch entry, the instructions and docs, and the far-side executor (`tts-command-elevenlabs-19-mcp-tts-registration.md`).
- Audio playback from the MCP tool.
- Resolving a projected child's run clone on the remote branch, and cancelling a forwarded remote request.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
2. Read `src/mcp/tts-executor.ts` and confirm: the identity check comes first; no path reaches `runTts` or `speak` after an aborted signal; the remote test is `tab?.remote` alone; every result except a `Wrote …` success has `isError: true`; and nothing is imported from `src/play/`. A call that reaches the core with no identity, or a remote tab resolved against the local launch directory, is a failure. The tool is not advertised until the next subplan, whose verification exercises it from a harness.
