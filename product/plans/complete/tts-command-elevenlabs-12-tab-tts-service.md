# Add `runTtsInTab`: local and remote routing, `--play` playback and refusals, and the TTS disable notice

**Complexity: 6/10** — 14 requirements, 20 test scenarios, ~55 added lines in 1 new and 1 edited file (p=5.81)

## Goal

A `tts` line runs on the side that owns the tab. This subplan adds the tab-level service every in-process caller uses: it parses the line, refuses `--play` for agents and in remote tabs, sends a remote tab's command to the remote machine through the path-free `speak` request, and otherwise runs the core against the local tab's root with the machine's tokens, posting a `TTS provider … disabled` notification when a provider breaks and queuing the written clip in the audio tab when `--play` was given. The typed command and the ACP routing call it in later subplans.

This is subplan 12 of 19 decomposed from `product/plans/complete/tts-command-with-elevenlabs-provider.md`. It depends on `tts-command-elevenlabs-7-command-parser.md` (`parseTts`, `TtsCommand`), `tts-command-elevenlabs-9-core-run.md` (`runTts`, `TtsOutcome`), and `tts-command-elevenlabs-11-remote-tts-operation.md` (`pathFree().speak`, resolving `{ text, ok }`). Those must land first; this subplan's commit compiles only on top of them.

## Requirements

1. A local tab's line runs on the machine running Janissary with that machine's tokens and the tab's workspace root: its workspace directory, or the launch directory when it has none. (Source requirement 40, local half.)
2. A remote tab's line runs on the remote machine through `port.pathFree().speak(parsed)` and never falls back to the local machine; its `tts file` path, `--output`, and default output resolve on the remote side, and the `text` the remote answers is printed unchanged, whether `ok` is true or false. (Source requirement 36, routing half; source requirement 37, last sentence.)
3. A remote tab with no live connection, or whose workspace is still being prepared, gives `Remote connection unavailable.` and runs nothing locally. (Source requirement 37.)
4. A remote connection that drops gives `The remote connection ended.`, and one that stops answering gives `The remote machine did not answer in time.`. (Source requirement 37.)
5. With `--play`, after a successful local write the file is queued in the audio tab exactly as typing `play <absolute path>` queues it, and the output is still the one `Wrote …` line. (Source requirement 32.)
6. When playback refuses (its refusal line, such as `play: <file>: no such file`), that line is appended after the `Wrote …` line, on the next line. (Source design decision on playback.)
7. Without `--play`, nothing is opened or played. (Source requirement 33.)
8. With `--play`, a local run that fails prints only its failure line and plays nothing. (Source requirements 32 and 33: playback follows only a successful write.)
9. `--play` in a remote tab gives `TTS: --play is not available in a remote tab.` and sends nothing: no port is opened and nothing runs locally. (Source requirement 34.)
10. A line from an ACP agent (`agent: true`) that carries `--play` gives `TTS: --play is not available to agents.` and sends nothing, in a local or a remote tab. (Source requirement 35, tab half.)
11. When a local run disables a provider, one notification `TTS provider "<name>" disabled: <reason>.` is posted, attributed to the tab the command ran in. (Source requirement 29, local notification half.)
12. A malformed line returns `parseTts`'s usage text unchanged, without looking up the tab, opening a port, or running anything. (Consequence of source requirements 7 and 8: usage lines send nothing.)
13. When the caller passes a signal, the local run is tied to it: an abort rejects without trying another provider or writing a file, and the rejection reaches the caller. (Source requirement 42, tab half.)
14. A forwarded remote run takes no signal: the caller's signal is not passed to `speak`, so there is no cancellation on the caller's side. (Source requirement 42, tab half.)

## Design decisions

- `src/web/disabled-notice.ts` gives `reportProviderDisabled` a third parameter, `subject: string = 'Web'`, used as the first word of the message (`<subject> provider "<name>" disabled: <reason>.`), so the TTS caller passes `'TTS'`. The two existing callers, `src/web/tab-run.ts` and `src/subagent/attempt-host.ts`, pass two arguments and stay unchanged; the default keeps them compiling and keeps their wording. See [Assumption 1](#assumptions) and [Assumption 2](#assumptions).
- A new `src/tts/tab-tts.ts` exports `TtsTabOptions` (`{ signal?: AbortSignal; agent?: boolean }`) and `runTtsInTab(managers, label, input, options: TtsTabOptions = {}): Promise<string>`. Subplans 13, 16, and 18 consume these names.
- `runTtsInTab` decides in this order, returning at the first match:
  1. `parseTts(input)`; an `{ error }` result is returned as it is (requirement 12).
  2. `options.agent` and `parsed.play` → `TTS: --play is not available to agents.` (requirement 10). This check comes before the remote check, so an agent's `--play` in a remote tab gets the agent line.
  3. `root = localReadRoot(managers, label)`; `root === undefined` (a remote tab) and `parsed.play` → `TTS: --play is not available in a remote tab.` (requirement 9). See [Assumption 3](#assumptions).
  4. `root === undefined` → `withRemoteTabPort(managers, label, 'tts', …)`, whose callback awaits `port.pathFree().speak(parsed)` and returns its `text`, and catches a rejection and returns `errorText(error)`, exactly as `runWebSubcommandInTab` wraps its `remote` callback. The signal is not passed (requirement 14). See [Assumption 4](#assumptions), [Assumption 5](#assumptions), and [Assumption 6](#assumptions).
  5. Otherwise `outcome = await runTts(root, parsed, { tokens: getProjectTokens(), fetch: globalThis.fetch, signal: options.signal, reportDisabled: reportProviderDisabled(managers, label, 'TTS') })`. A `failure` outcome, or an `ok` outcome without `play`, returns `outcome.text`. An `ok` outcome with `play` goes to playback. See [Assumption 7](#assumptions).
- Playback calls `runPlay(managers, \`play ${outcome.path}\`, label)` with the absolute path unquoted. `parsePlay` strips the leading `play` keyword and takes the rest of the line verbatim, trimmed, with no quote handling, so a path holding spaces plays as written and quoting it would make the quotes part of the target. The path cannot carry leading or trailing whitespace, because it starts at the absolute root and ends in `.wav` or `.mp3` (`tts-command-elevenlabs-8-output-path.md`). `runPlay` resolves an absolute target as written, checks the extension case-insensitively, and queues the file through the audio plugin's inline opener; a returned refusal line is appended as `${outcome.text}\n${refusal}`, and `undefined` returns `outcome.text` alone. `runPlay` opens the audio tab in the active tab's group when none is open and moves focus to it, per `product/specs/audio-tab.md`; nothing here restates that. See [Assumption 8](#assumptions), [Assumption 9](#assumptions), and [Assumption 10](#assumptions).
- It does not reuse `runWebSubcommandInTab`, because that helper has no hook for the `--play` refusals between parsing and routing or for playback after a local success, and it hard-codes the `Web` subject; the routing is the same two branches.
- A rejection from the local `runTts` (an abort, or an unexpected host error such as a write permission error) is not caught and propagates to the caller, as `runWebSubcommandInTab` lets its `core` rejection propagate. Each caller maps it in its own subplan.
- Imports in `src/tts/tab-tts.ts` are direct `.js` relative imports: `../managers.js` (type), `./command.js`, `./run.js`, `../file-read/tab-read.js`, `../file-read/remote-tab-port.js`, `../project/tokens.js`, `../web/disabled-notice.js`, `../play/run.js`, and `../error-text.js`. The file is about 45 code lines, well under the 200-line limit.

## Preserved behavior

1. Web provider disable notifications keep their wording. Regression to prevent: the new subject parameter changing `Web provider "<name>" disabled: <reason>.` when no subject is passed. Test: `src/web/disabled-notice.test.ts` "returns a callback that posts the disabled-provider notice". (Source preserved behavior 5.)
2. A local `web search` still posts the web notice through the unchanged two-argument caller. Regression to prevent: `src/web/tab-run.ts` posting any subject other than `Web`. Test: `src/web/search/tab-search.test.ts` "posts one notification when a local search disables a provider".

## Assumptions

1. `reportProviderDisabled` returns a callback that posts a `plugin-failure` notification for the given label with the web wording: `src/web/disabled-notice.ts:4` `export function reportProviderDisabled(managers: Managers, label: string): (name: string, reason: string) => void {` and line 6 `` notify(managers, 'plugin-failure', label, `Web provider "${name}" disabled: ${reason}.`); ``.
2. The only production callers pass two arguments: `src/web/tab-run.ts:47` `reportDisabled: reportProviderDisabled(managers, label),` and `src/subagent/attempt-host.ts:20` `const webOptions = { reportDisabled: reportProviderDisabled(managers, run.caller.label) };`.
3. A local tab's root is its workspace directory or the launch directory, and a remote tab has none: `src/file-read/tab-read.ts:8` `export function localReadRoot(managers: Managers, label: string): string | undefined {` with `if (tab?.remote) return undefined;` and `return tab?.workspaceDir ?? managers.tab.launchDir;`.
4. `withRemoteTabPort` returns `Remote connection unavailable.` without running the callback when the channel, readiness, or workspace is missing: `src/file-read/remote-tab-port.ts:28` `if (!opened) return REMOTE_UNAVAILABLE;`.
5. `withRemoteTabPort` disposes the port after the callback settles: `src/file-read/remote-tab-port.ts:32` `opened.port.dispose();`.
6. The web tab runner catches a remote rejection and returns its message with `errorText`: `src/web/tab-run.ts:39` `return errorText(error);`; a request with no refusal shape rejects with the ended or timed-out reason as the error message: `src/file-navigator/remote/port-requests.ts:92` `if (!refusal.classified) throw new Error(reason);`, with `src/file-navigator/remote/port-requests.ts:24` `export const ENDED_REASON = 'The remote connection ended.';` and line 25 `export const TIMED_OUT_REASON = 'The remote machine did not answer in time.';`.
7. The project tokens are read through a getter: `src/project/tokens.ts:134` `export function getProjectTokens(): ProjectTokens {`.
8. `parsePlay` takes the rest of the line after `play` verbatim, trimmed, without quote handling: `src/commands/play.ts:11` `const target = command.replace(/^play\b\s*/iu, '').trim();`. `src/play/run.test.ts` "takes the target whole, so a path holding a space resolves" pins it.
9. `runPlay` returns a refusal line or `undefined`, and on success queues the resolved file through the playable plugin's inline opener with the typed line as its command: `src/play/run.ts:25` `export function runPlay(managers: Managers, input: string, label: string): string | undefined {` and line 37 `void managers.plugins.runOpener(plugin, 'inline', file, { label, command: input });`. An absolute target is used as written: `src/tab/resolve-path.ts:10` `return path.isAbsolute(expanded) ? expanded : path.resolve(managers.tab.workingDirOf(label), expanded);`.
10. `.wav` and `.mp3` are claimed by the playable audio plugin, and the extension lookup is case-insensitive: `src/plugins/audio/manifest.ts:14` `'.mp3': 'audio/mpeg',`, `src/plugins/audio/manifest.ts:17` `'.wav': 'audio/wav',`, `src/openers/index.ts:45` `const lowerExtension = extension.toLowerCase();`.

## Existing functionality

1. Typed-command routing between local and remote tabs, the shape to follow: `src/web/tab-run.ts:24` `export async function runWebSubcommandInTab<P extends object>(`.
2. The remote port session with the unavailable line and disposal: `src/file-read/remote-tab-port.ts:21` `export async function withRemoteTabPort(`.
3. The local root lookup: `src/file-read/tab-read.ts:8` `localReadRoot`.
4. The disabled-provider notification: `src/web/disabled-notice.ts:4` `reportProviderDisabled`.
5. Audio-tab playback of a file: `src/play/run.ts:25` `runPlay`.
6. The project tokens: `src/project/tokens.ts:134` `getProjectTokens`.
7. Error-to-line mapping: `src/error-text.ts:1` `export function errorText(error: unknown): string {`.
8. The test harness to copy for the tab service (hoisted mocks, `managersWith` fake, a `withRemoteTabPort` mock that invokes the callback with a fake port): `src/web/search/tab-search.test.ts` `describe('searchWebInTab', () => {`.

## Implementation steps

1. **Subject parameter.** In `src/web/disabled-notice.ts`, add the `subject` parameter defaulting to `'Web'` and use it as the message's first word. Add a test to `src/web/disabled-notice.test.ts` for the `TTS` subject. No caller changes. Build and check: `$janissary/scripts/run.mjs check-diff`.
2. **Tab service.** Add `src/tts/tab-tts.ts` and `src/tts/tab-tts.test.ts` as decided above. Nothing calls `runTtsInTab` yet; subplans 13 and 16 add the callers. Build and check: `$janissary/scripts/run.mjs check-diff`.

Example outputs (from tests):

```
(local) tts text Hi --play            → Wrote <root>/.janissary/tts/tts-20261221-143005.wav (1.00 s).   (runPlay called with "play <root>/.janissary/tts/tts-20261221-143005.wav")
(local, playback refused)             → Wrote /ws/a b/x.wav (1.00 s).
                                        play: /ws/a b/x.wav: no such file
(remote) tts text Hi --play           → TTS: --play is not available in a remote tab.
(agent) tts text Hi --play            → TTS: --play is not available to agents.
(remote, no connection) tts text Hi   → Remote connection unavailable.
(remote, dropped) tts text Hi         → The remote connection ended.
```

## Tests

- `src/web/disabled-notice.test.ts`: the existing test keeps the web wording (preserved behavior 1); a new test "posts the notice with the given subject" calls `reportProviderDisabled(managers, 'janus', 'TTS')` and expects `TTS provider "<name>" disabled: <reason>.` for label `janus` (requirement 11).
- `src/tts/tab-tts.test.ts`, mocking `./run.js` (`runTts`), `../play/run.js` (`runPlay`), `../file-read/remote-tab-port.js` (`withRemoteTabPort`, `REMOTE_UNAVAILABLE`), `../notifications/index.js` (`notify`), and `../project/tokens.js` (`getProjectTokens`), with `parseTts` real and a fake `managers.tab` as `src/web/search/tab-search.test.ts` builds one:
  - a local tab with a workspace directory runs `runTts` with that root, the parsed command, the project tokens, `globalThis.fetch`, and no signal, and returns its text (requirement 1);
  - a local tab without a workspace directory runs with the launch directory (requirement 1);
  - a passed signal reaches `runTts` (requirement 13);
  - a rejection from `runTts` propagates unchanged (requirement 13);
  - the `reportDisabled` handed to `runTts` posts `TTS provider "elevenlabs" disabled: boom.` once for the tab's label (requirement 11);
  - a remote tab calls `withRemoteTabPort` with prefix `tts` and the fake port's `pathFree().speak` with the parsed command only, prints its `text` for both `ok: true` and `ok: false`, and never calls `runTts` (requirements 2, 14);
  - a remote tab with no connection returns `Remote connection unavailable.` and never calls `runTts` (requirement 3);
  - a `speak` rejecting with `The remote connection ended.` and with `The remote machine did not answer in time.` returns that line (requirement 4);
  - `--play` after a local `ok` outcome whose path holds a space calls `runPlay(managers, 'play <that path>', label)` once and returns only the `Wrote …` line when `runPlay` returns `undefined` (requirement 5);
  - a `runPlay` refusal is appended on the next line (requirement 6);
  - no `--play` after a local success does not call `runPlay` (requirement 7);
  - `--play` after a `failure` outcome returns the failure text and does not call `runPlay` (requirement 8);
  - `--play` in a remote tab returns the remote refusal and calls neither `withRemoteTabPort` nor `runTts` (requirement 9);
  - `agent: true` with `--play` returns the agent refusal in a local and in a remote tab, calling neither `withRemoteTabPort` nor `runTts`; `agent: true` without `--play` runs locally as usual (requirement 10);
  - a malformed line such as `tts speak` returns `TTS_USAGE` without a tab lookup, a port, or `runTts` (requirement 12).
- `src/web/search/tab-search.test.ts` "posts one notification when a local search disables a provider" keeps passing (preserved behavior 2).

## Out of scope

- Registering the typed command, the help page, and `product/specs/tts.md` (`tts-command-elevenlabs-13-typed-command-and-help.md`).
- ACP and MCP callers, and mapping a rejection to a caller's cancellation line (`tts-command-elevenlabs-16-acp-tts-tool.md`, `tts-command-elevenlabs-18-mcp-local-tts-executor.md`).
- Reading `tts file` text, output paths, and the provider walk (`tts-command-elevenlabs-9-core-run.md`).
- Playing a clip written on a remote host in the local audio tab.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
2. There is no entry point that reaches `runTtsInTab` yet, so this check is reading-based. Read `src/web/disabled-notice.ts` and confirm the default subject is `'Web'`, and grep `reportProviderDisabled(` under `src/` to confirm only `src/tts/tab-tts.ts` passes a third argument. Read `src/tts/tab-tts.ts` and confirm the agent refusal is checked before the remote refusal, both before `withRemoteTabPort` and `runTts`, that the signal is passed only to `runTts`, and that `runPlay` is called only after an `ok` outcome with `parsed.play`, with an unquoted `play <path>` line. Any other order, a quoted path, or a signal reaching `speak` is a failure. The end-to-end playback and remote checks are in `tts-command-elevenlabs-13-typed-command-and-help.md` (its Verification steps 2 and 4).
